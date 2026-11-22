import type {
  AssignedDocumentItem,
  DocumentLifecycleState,
  RecordDocumentResource,
} from '../types/documents.types';

export function formatDocumentDateEs(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Convierte un RecordDocumentResource del backend al formato unificado del Visor Documental y Bandeja.
 */
export function toAssignedDocumentItem(doc: RecordDocumentResource): AssignedDocumentItem {
  const updatedOrCreated = doc.updatedAt || doc.createdAt;
  const parsedTimestamp = new Date(updatedOrCreated || 0).getTime();

  return {
    documentId: doc.documentId,
    versionId: doc.latestVersionId,
    currentVersionNumber: doc.currentVersionNumber,
    documentCode: doc.documentCode,
    title: doc.metadata?.title || doc.documentCode,
    expedientCode: doc.expedientCode,
    expedientTitle: doc.expedientTitle,
    seriesCode: doc.seriesCode,
    seriesName: doc.seriesName,
    departmentName: doc.departmentName,
    confidentiality: doc.confidentiality,
    status: doc.lifecycleState,
    assignedAtLabel: formatDocumentDateEs(updatedOrCreated),
    assignedTimestamp: Number.isNaN(parsedTimestamp) ? 0 : parsedTimestamp,
    requiresDnieSignature:
      Boolean(doc.requiresSignature) || doc.lifecycleState === 'PENDING_SIGNATURE',
    summary: doc.metadata?.semanticSummary || '',
    canAcceptNewVersion: doc.canAcceptNewVersion,
    requiresSignature: doc.requiresSignature,
    totalSignaturesCount: doc.totalSignaturesCount,
    pendingSignaturesCount: doc.pendingSignaturesCount,
    completedSignaturesCount: doc.completedSignaturesCount,
    canCurrentUserSign: doc.canCurrentUserSign,
    signersSummary: doc.signersSummary ?? null,
  };
}

export type DocumentSignatureBadgeTone = 'ready' | 'pending' | 'signed' | 'none';

export interface DocumentSignatureBadgeInfo {
  tone: DocumentSignatureBadgeTone;
  label: string;
  badgeClass: string;
  signersSummary: string | null;
}

export function resolveDocumentSignatureBadge(params: {
  lifecycleState: DocumentLifecycleState;
  requiresSignature?: boolean;
  pendingSignaturesCount?: number;
  completedSignaturesCount?: number;
  canCurrentUserSign?: boolean;
  signersSummary?: string | null;
}): DocumentSignatureBadgeInfo {
  const pendingCount = params.pendingSignaturesCount ?? 0;
  const completedCount = params.completedSignaturesCount ?? 0;
  const summary = params.signersSummary?.trim() ? params.signersSummary.trim() : null;

  if (params.canCurrentUserSign) {
    return {
      tone: 'ready',
      label: 'Listo para tu firma',
      badgeClass: 'bg-blue-50 border-blue-300 text-blue-800',
      signersSummary: summary,
    };
  }

  if (pendingCount > 0) {
    return {
      tone: 'pending',
      label: `Pendiente de firma (${pendingCount})`,
      badgeClass: 'bg-amber-50 border-amber-200 text-amber-800',
      signersSummary: summary,
    };
  }

  if (
    params.lifecycleState === 'SIGNED' ||
    (completedCount > 0 && pendingCount === 0)
  ) {
    return {
      tone: 'signed',
      label: 'Firmado',
      badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-700',
      signersSummary: summary,
    };
  }

  if (params.requiresSignature) {
    return {
      tone: 'pending',
      label: 'Pendiente de firma',
      badgeClass: 'bg-amber-50 border-amber-200 text-amber-800',
      signersSummary: summary,
    };
  }

  return {
    tone: 'none',
    label: 'Sin firma requerida',
    badgeClass: 'bg-slate-100 border-slate-200 text-slate-600',
    signersSummary: summary,
  };
}
