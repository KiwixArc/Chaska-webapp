import { tokenStore } from '../../../core/auth/tokenStore';
import { isUuid } from '../services/documentViewerService';
import type { AssignedDocumentItem } from '../types/documents.types';

const STORAGE_KEY_PREFIX = 'chasca_recent_documents_v1_';
const MAX_RECENT_DOCUMENTS = 25;

export const RECENT_DOCUMENTS_UPDATED_EVENT = 'chasca:recent-documents-updated';

export interface RecentDocumentEntry extends AssignedDocumentItem {
  lastAccessedAt: number;
}

function resolveUserKey(userKey?: string | null): string {
  const candidate =
    userKey?.trim() ||
    tokenStore.getSession()?.accountId ||
    tokenStore.getSession()?.username ||
    'global';
  return candidate.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function buildStorageKey(userKey?: string | null): string {
  return `${STORAGE_KEY_PREFIX}${resolveUserKey(userKey)}`;
}

function isValidStoredEntry(item: unknown): item is RecentDocumentEntry {
  if (!item || typeof item !== 'object') return false;
  const candidate = item as Partial<RecentDocumentEntry>;
  return (
    typeof candidate.documentId === 'string' &&
    candidate.documentId.trim().length > 0 &&
    typeof candidate.documentCode === 'string' &&
    typeof candidate.title === 'string'
  );
}

/**
 * Lee los documentos recientes persistidos en localStorage para el usuario actual,
 * ordenados del acceso más reciente al más antiguo.
 */
export function getRecentDocuments(userKey?: string | null): RecentDocumentEntry[] {
  if (typeof window === 'undefined' || !window.localStorage) {
    return [];
  }
  try {
    const raw = window.localStorage.getItem(buildStorageKey(userKey));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidStoredEntry)
      .sort((a, b) => (b.lastAccessedAt ?? 0) - (a.lastAccessedAt ?? 0));
  } catch {
    return [];
  }
}

/**
 * Registra o actualiza un documento en la lista de documentos recientes en localStorage.
 */
export function recordRecentDocument(
  doc: AssignedDocumentItem,
  userKey?: string | null
): void {
  if (typeof window === 'undefined' || !window.localStorage) {
    return;
  }
  if (!doc?.documentId || !isUuid(doc.documentId)) {
    return;
  }

  try {
    const key = buildStorageKey(userKey);
    const current = getRecentDocuments(userKey);
    const nextEntry: RecentDocumentEntry = {
      ...doc,
      lastAccessedAt: Date.now(),
    };
    const deduplicated = current.filter(
      (item) => item.documentId !== doc.documentId
    );
    const updated = [nextEntry, ...deduplicated].slice(0, MAX_RECENT_DOCUMENTS);
    window.localStorage.setItem(key, JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent(RECENT_DOCUMENTS_UPDATED_EVENT));
  } catch {
    // Ignorar errores de cuota o acceso restringido a localStorage
  }
}

/**
 * Sincroniza los documentos recientes guardados en localStorage con los documentos vivos del backend.
 * Garantiza que:
 * 1) Los documentos recientes en localStorage reflejen estado/versión actualizados del backend.
 * 2) Si aún no hay historial en localStorage, se muestren por defecto los documentos más recientes del backend.
 */
export function mergeRecentWithLiveDocuments(
  liveDocs: AssignedDocumentItem[],
  userKey?: string | null
): {
  recentDocs: AssignedDocumentItem[];
  allMergedDocs: AssignedDocumentItem[];
  recentAccessMap: Map<string, number>;
} {
  const stored = getRecentDocuments(userKey);
  const liveById = new Map<string, AssignedDocumentItem>();
  for (const doc of liveDocs) {
    liveById.set(doc.documentId, doc);
  }

  const recentAccessMap = new Map<string, number>();
  const seenIds = new Set<string>();
  const orderedRecent: AssignedDocumentItem[] = [];

  for (const entry of stored) {
    if (seenIds.has(entry.documentId)) continue;
    const liveMatch = liveById.get(entry.documentId);
    if (liveMatch) {
      orderedRecent.push(liveMatch);
      seenIds.add(entry.documentId);
      recentAccessMap.set(entry.documentId, entry.lastAccessedAt || 0);
    } else if (isUuid(entry.documentId)) {
      orderedRecent.push(entry);
      seenIds.add(entry.documentId);
      recentAccessMap.set(entry.documentId, entry.lastAccessedAt || 0);
    }
  }

  const remainingLiveSorted = [...liveDocs]
    .filter((doc) => !seenIds.has(doc.documentId))
    .sort((a, b) => b.assignedTimestamp - a.assignedTimestamp);

  const recentDocs = [...orderedRecent, ...remainingLiveSorted];

  const extraStoredUuids = orderedRecent.filter(
    (doc) => !liveById.has(doc.documentId)
  );
  const allMergedDocs = [...liveDocs, ...extraStoredUuids];

  return { recentDocs, allMergedDocs, recentAccessMap };
}
