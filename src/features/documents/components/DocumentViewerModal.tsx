import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  CheckCircle2,
  Clock,
  Download,
  FileCheck2,
  FileText,
  FileUp,
  History,
  KeyRound,
  Lock,
  PenLine,
  Plus,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
  XCircle,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError } from '../../../core/api/apiError';
import { useAuth } from '../../../core/auth/AuthProvider';
import { useAuthorizationPolicy } from '../../../core/auth/useAuthorizationPolicy';
import { useKillAgent } from '../../../core/hardware/KillAgentProvider';
import { isAbortError, isKillAgentError } from '../../../core/hardware/killAgentClient';
import { authService } from '../../iam/services/authService';
import { organizationQueryKeys } from '../../organization/hooks/useOrganizationQueries';
import { documentViewerService, isUuid } from '../services/documentViewerService';
import { recordDocumentService } from '../services/recordDocumentService';
import type {
  AssignedDocumentItem,
  CertificateValidityStatus,
  DocumentConfidentiality,
  DocumentValidityStatus,
  DocumentVersionResource,
  DocumentWorkflowStatus,
  IntegrityVerdict,
  PrepareDigitalSignatureRequest,
  SignatureRole,
  SignatureSlotEvaluationResource,
  SlotStatus,
  TsaStatus,
} from '../types/documents.types';
import { DocumentTraceabilityModal } from './DocumentTraceabilityModal';
import { DocumentWatermarkOverlay } from './DocumentWatermarkOverlay';
import { UploadDocumentModal, type VersionUploadTarget } from './UploadDocumentModal';
import { recordRecentDocument } from '../utils/recentDocumentsStorage';

/**
 * Props públicas del visor documental e inspector PKI {@link DocumentViewerModal}.
 */
export interface DocumentViewerModalProps {
  /** Documento seleccionado a inspeccionar; si es `null` el modal no se renderiza. */
  document: AssignedDocumentItem | null;
  /** Versión específica a preseleccionar al abrir el visor (por defecto la última versión). */
  versionId?: string;
  /** Indicador heredado de capacidad de firma; el visor evalúa el permiso efectivo vía ABAC. */
  canSign?: boolean;
  /** Estado externo de tarjeta lista; se combina con `useKillAgent().isCardReady`. */
  isCardReady?: boolean;
  /** Callback de cierre del modal (botón cerrar o tecla `Escape`). */
  onClose: () => void;
}

const CONFIDENTIALITY_LABELS: Record<DocumentConfidentiality, string> = {
  PUBLIC: 'Público',
  INTERNAL: 'Interno',
  CONFIDENTIAL: 'Confidencial',
  RESTRICTED: 'Restringido',
};

const CONFIDENTIALITY_BADGE_STYLES: Record<DocumentConfidentiality, string> = {
  PUBLIC: 'bg-slate-700/80 text-slate-200 border-slate-600',
  INTERNAL: 'bg-sky-900/60 text-sky-200 border-sky-700/70',
  CONFIDENTIAL: 'bg-amber-900/50 text-amber-200 border-amber-700/70',
  RESTRICTED: 'bg-rose-900/60 text-rose-200 border-rose-700/70',
};

const WORKFLOW_STATUS_LABELS: Record<DocumentWorkflowStatus, string> = {
  SIGNED: 'Firmado',
  PENDING_SIGNATURE: 'Por firmar',
  IN_REVIEW: 'En revisión',
  DRAFT: 'Borrador',
  ARCHIVED: 'Archivado',
  DEEP_ARCHIVED: 'Archivo histórico',
};

const WORKFLOW_BADGE_STYLES: Record<DocumentWorkflowStatus, string> = {
  SIGNED: 'bg-emerald-900/60 text-emerald-200 border-emerald-700/70',
  PENDING_SIGNATURE: 'bg-amber-900/60 text-amber-200 border-amber-700/70',
  IN_REVIEW: 'bg-blue-900/60 text-blue-200 border-blue-700/70',
  DRAFT: 'bg-slate-700/80 text-slate-200 border-slate-600',
  ARCHIVED: 'bg-slate-700/80 text-slate-200 border-slate-600',
  DEEP_ARCHIVED: 'bg-slate-700/80 text-slate-200 border-slate-600',
};

const VERSION_PILL_STATE_STYLES: Record<DocumentWorkflowStatus, string> = {
  SIGNED: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/40',
  PENDING_SIGNATURE: 'bg-amber-500/20 text-amber-200 border-amber-400/40',
  IN_REVIEW: 'bg-blue-500/20 text-blue-200 border-blue-400/40',
  DRAFT: 'bg-slate-700 text-slate-200 border-slate-600',
  ARCHIVED: 'bg-slate-700 text-slate-300 border-slate-600',
  DEEP_ARCHIVED: 'bg-slate-700 text-slate-300 border-slate-600',
};

const SLOT_STATUS_META: Record<
  SlotStatus,
  { label: string; badgeClass: string }
> = {
  COMPLETED: {
    label: 'Firmado',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  PENDING: {
    label: 'Pendiente',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  REJECTED: {
    label: 'Rechazado',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

const SIGNATURE_ROLE_LABELS: Record<string, string> = {
  AUTHOR: 'Elaboración',
  CREATOR: 'Elaboración',
  REVIEWER: 'Revisión técnica',
  APPROVER: 'Aprobación',
  SIGNER: 'Firma titular',
};

const REQUEST_SIGNATURE_ROLE_OPTIONS: Array<{
  value: SignatureRole;
  label: string;
}> = [
  { value: 'APPROVER', label: 'Aprobación (Firma ejecutiva)' },
  { value: 'REVIEWER', label: 'Revisión (Visto bueno)' },
  { value: 'AUTHOR', label: 'Elaboración' },
];

const DOCUMENT_VALIDITY_LABELS: Record<
  DocumentValidityStatus,
  { label: string; badgeClass: string }
> = {
  VALID: {
    label: 'Vigente',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  EXPIRING_SOON: {
    label: 'Por vencer',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  EXPIRED: {
    label: 'Expirado',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  LEGAL_HOLD: {
    label: 'En resguardo legal',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  ARCHIVED: {
    label: 'Archivado',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
  },
};

const CERTIFICATE_VALIDITY_LABELS: Record<
  CertificateValidityStatus,
  { label: string; badgeClass: string }
> = {
  VALID: {
    label: 'Vigente',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  EXPIRING_SOON: {
    label: 'Por vencer',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  EXPIRED: {
    label: 'Expirado',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  REVOKED: {
    label: 'Revocado',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
  UNVERIFIABLE: {
    label: 'No verificable',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const TSA_STATUS_LABELS: Record<
  TsaStatus,
  { label: string; badgeClass: string }
> = {
  VERIFIED: {
    label: 'Verificado',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  AVAILABLE: {
    label: 'Disponible',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
  },
  UNAVAILABLE: {
    label: 'No disponible',
    badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
  },
  DISABLED: {
    label: 'Deshabilitado',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200',
  },
  INVALID: {
    label: 'Inválido',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
  },
};

const INTEGRITY_VERDICT_META: Record<
  IntegrityVerdict,
  { label: string; cardClass: string }
> = {
  INTACT: {
    label: 'Documento íntegro y sin alteraciones',
    cardClass: 'bg-emerald-50/70 border-emerald-200 text-emerald-900',
  },
  WITH_OBSERVATIONS: {
    label: 'Con observaciones',
    cardClass: 'bg-amber-50/70 border-amber-200 text-amber-900',
  },
  TAMPERED: {
    label: 'Posible alteración detectada',
    cardClass: 'bg-rose-50/80 border-rose-200 text-rose-900',
  },
};

const LAYER_FRIENDLY_LABELS: Record<string, string> = {
  STORAGE_VS_VERSION: 'Almacenamiento en bóveda',
  VERSION_VS_SIGNATURE: 'Firmas electrónicas',
  AUDIT_TRAIL_HMAC: 'Registro de auditoría',
};

const KILL_AGENT_SIGNING_ERRORS: Record<string, string> = {
  PIN_INCORRECT: 'El PIN ingresado en tu DNIe es incorrecto.',
  PIN_LOCKED:
    'El DNIe ha quedado bloqueado por agotar los intentos de PIN. Acude a RENIEC con tu código PUK.',
  PIN_TIMEOUT:
    'Se agotó el tiempo de espera para ingresar tu PIN en la ventana de KILLAgent.',
  USER_CANCELLED: 'La firma electrónica fue cancelada desde KILLAgent.',
  CARD_NOT_PRESENT:
    'No se detectó el DNIe en la lectora. Inserta tu tarjeta e inténtalo nuevamente.',
  CERTIFICATE_EXPIRED:
    'El certificado digital de tu DNIe ha caducado y no puede emplearse para firmar.',
  OPERATION_IN_PROGRESS:
    'Ya existe una operación de firma o validación con PIN en curso en tu estación.',
  PKCS11_ERROR:
    'No se pudo leer el chip del DNIe. Verifica la conexión de tu lectora e inténtalo nuevamente.',
  INVALID_SIGNING_INTENT:
    'La autorización criptográfica de firma (signingIntent) es inválida o ha expirado. Reintenta la operación.',
};

function formatDateTimeEs(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateOnlyEs(value: string | null | undefined): string {
  if (!value) return '—';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function extractCommonName(dn: string | null | undefined): string {
  if (!dn) return 'Titular no especificado';
  const match = dn.match(/CN=([^,]+)/i);
  return match?.[1]?.trim() || dn;
}

function cleanProviderName(name: string | null | undefined): string {
  if (!name) return 'Servicio de sello de tiempo oficial';
  return name.replace(/\s*\(RFC\s*3161\)/gi, '').trim();
}

function formatKillAgentError(err: unknown): {
  tone: 'warning' | 'error';
  message: string;
} {
  if (isAbortError(err)) {
    return {
      tone: 'warning',
      message: 'Firma cancelada por el usuario antes de completarse.',
    };
  }
  if (isKillAgentError(err)) {
    if (err.errorCode === 'USER_CANCELLED') {
      return {
        tone: 'warning',
        message: KILL_AGENT_SIGNING_ERRORS.USER_CANCELLED,
      };
    }
    const baseMsg = KILL_AGENT_SIGNING_ERRORS[err.errorCode] || err.message;
    const attemptsInfo =
      err.errorCode === 'PIN_INCORRECT' && typeof err.attemptsRemaining === 'number'
        ? ` Intentos restantes: ${err.attemptsRemaining}.`
        : '';
    return {
      tone: 'error',
      message: `${baseMsg}${attemptsInfo}`,
    };
  }
  if (err instanceof ApiError) {
    return { tone: 'error', message: err.userMessage };
  }
  if (err instanceof Error) {
    return { tone: 'error', message: err.message };
  }
  return {
    tone: 'error',
    message: 'No se pudo completar la firma electrónica. Inténtalo nuevamente.',
  };
}

/**
 * Visor PDF inmutable y consola de verificación criptográfica PAdES-LTV / ABAC.
 *
 * Orquesta:
 * - Carga de historial de versiones (`getDocumentVersions`), resumen PKI (`getViewerSummary`)
 *   y binario PDF protegido (`getDocumentContentBlob` con `X-Target-Sensitivity` y soporte 428 Step-Up).
 * - Marca de agua dinámica de trazabilidad ({@link DocumentWatermarkOverlay}) sobre el lienzo PDF.
 * - Flujo de firma electrónica PAdES-BASELINE-LT (`ETSI.CAdES.detached`) fail-closed con DNIe 3.0:
 *   recuperación obligatoria del certificado `FIR` (`getSigningCertificate` + precarga automática vía
 *   `reauth-challenges` / `signAuthChallenge` si `KILLAgent` fue reiniciado) -> `prepareDigitalSignature` ->
 *   `KillAgentProvider.signDocumentDigest` (PIN nativo) -> `executeDigitalSignature`.
 * - Creación/rechazo de espacios de firma (`SignatureSlot`) y carga de nuevas versiones ({@link UploadDocumentModal}).
 */
export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  document,
  versionId,
  isCardReady = false,
  onClose,
}) => {
  if (!document) return null;

  const initialVersionId = versionId ?? document.versionId ?? null;

  return (
    <DocumentViewerModalContent
      key={`${document.documentId}::${initialVersionId ?? 'latest'}`}
      document={document}
      initialVersionId={initialVersionId}
      isCardReadyProp={isCardReady}
      onClose={onClose}
    />
  );
};

interface DocumentViewerModalContentProps {
  document: AssignedDocumentItem;
  initialVersionId: string | null;
  isCardReadyProp: boolean;
  onClose: () => void;
}

const DocumentViewerModalContent: React.FC<DocumentViewerModalContentProps> = ({
  document,
  initialVersionId,
  isCardReadyProp,
  onClose,
}) => {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const policy = useAuthorizationPolicy();
  const {
    isConnected: isKillAgentConnected,
    hardwareStatus,
    isCardReady: isKillAgentCardReady,
    getSigningCertificate,
    signAuthChallenge,
    signDocumentDigest,
    retryConnection,
    queryHardwareStatus,
    cancelActiveOperation,
  } = useKillAgent();

  const isCardReady = isKillAgentCardReady || isCardReadyProp;
  const isRealDocument = isUuid(document.documentId);
  const signingAbortRef = useRef<AbortController | null>(null);

  const [activeVersionId, setActiveVersionId] = useState<string | null>(
    initialVersionId
  );
  const [zoom, setZoom] = useState<number>(100);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);

  // Estados de Firma Digital con DNIe 3.0
  const [signingPhase, setSigningPhase] = useState<
    'IDLE' | 'WAITING_PIN' | 'SUBMITTING'
  >('IDLE');
  const [signingTargetSlotId, setSigningTargetSlotId] = useState<string | null>(
    null
  );
  const [actionFeedback, setActionFeedback] = useState<{
    tone: 'success' | 'error' | 'warning';
    message: string;
  } | null>(null);

  // Estados de Solicitud de Firma (+ Solicitar firma)
  const [isRequestSignOpen, setIsRequestSignOpen] = useState(false);
  const [requestedRole, setRequestedRole] = useState<SignatureRole>('APPROVER');
  const [selectedAssigneeId, setSelectedAssigneeId] = useState<string>('');
  const [isCreatingSlot, setIsCreatingSlot] = useState(false);

  // Estados de Rechazo Inline de Espacio de Firma
  const [rejectingSlotId, setRejectingSlotId] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [isRejectingSlot, setIsRejectingSlot] = useState(false);

  // Modal de Subida de Nueva Versión
  const [isUploadNewVersionOpen, setIsUploadNewVersionOpen] = useState(false);

  // Modal de Trazabilidad Forense del Documento
  const [isTraceabilityOpen, setIsTraceabilityOpen] = useState(false);

  // Permisos iniciales del documento
  const baseCaps = useMemo(
    () =>
      policy.getDocumentCapabilities({
        confidentiality: document.confidentiality,
        status: document.status,
        requiresDnieSignature: document.requiresDnieSignature,
      }),
    [document, policy]
  );

  // 1. Consulta de versiones del documento
  const versionsQuery = useQuery({
    queryKey: ['document-versions', document.documentId],
    enabled: Boolean(baseCaps.canView && isRealDocument),
    retry: false,
    queryFn: () =>
      recordDocumentService.getDocumentVersions(
        document.documentId,
        document.confidentiality
      ),
  });

  const sortedVersionsAsc = useMemo<DocumentVersionResource[]>(() => {
    const list = versionsQuery.data ?? [];
    return [...list].sort((a, b) => (a.versionNumber ?? 0) - (b.versionNumber ?? 0));
  }, [versionsQuery.data]);

  const latestVersion = useMemo<DocumentVersionResource | null>(() => {
    if (sortedVersionsAsc.length === 0) return null;
    return sortedVersionsAsc[sortedVersionsAsc.length - 1];
  }, [sortedVersionsAsc]);

  const effectiveVersionId = useMemo<string | null>(() => {
    if (
      activeVersionId &&
      sortedVersionsAsc.some((v) => v.versionId === activeVersionId)
    ) {
      return activeVersionId;
    }
    return activeVersionId ?? latestVersion?.versionId ?? null;
  }, [activeVersionId, sortedVersionsAsc, latestVersion]);

  const activeVersionRecord = useMemo<DocumentVersionResource | null>(() => {
    if (!effectiveVersionId) return latestVersion;
    return (
      sortedVersionsAsc.find((v) => v.versionId === effectiveVersionId) ??
      latestVersion
    );
  }, [sortedVersionsAsc, effectiveVersionId, latestVersion]);

  const effectiveConfidentiality: DocumentConfidentiality =
    activeVersionRecord?.confidentiality ?? document.confidentiality;

  const caps = useMemo(
    () =>
      policy.getDocumentCapabilities({
        confidentiality: effectiveConfidentiality,
        status: activeVersionRecord?.lifecycleState ?? document.status,
        requiresDnieSignature: document.requiresDnieSignature,
      }),
    [policy, effectiveConfidentiality, activeVersionRecord?.lifecycleState, document]
  );

  // 2. Consulta de resumen de verificación por versión activa
  const summaryQuery = useQuery({
    queryKey: ['document-viewer-summary', document.documentId, effectiveVersionId],
    enabled: Boolean(caps.canView && isRealDocument && effectiveVersionId),
    retry: false,
    queryFn: () =>
      documentViewerService.getViewerSummary(
        effectiveVersionId as string,
        undefined,
        effectiveConfidentiality
      ),
  });

  // 3. Consulta del archivo PDF binario por versión activa
  const pdfBlobQuery = useQuery({
    queryKey: ['document-pdf-blob', document.documentId, effectiveVersionId],
    enabled: Boolean(caps.canView && isRealDocument && effectiveVersionId),
    retry: false,
    queryFn: () =>
      documentViewerService.getDocumentContentBlob(
        document.documentId,
        effectiveVersionId as string,
        false,
        effectiveConfidentiality
      ),
  });

  const contentBlob = pdfBlobQuery.data ?? null;
  const pdfUrl = useMemo(() => {
    if (!contentBlob) return null;
    return URL.createObjectURL(contentBlob);
  }, [contentBlob]);

  useEffect(() => {
    return () => {
      if (pdfUrl) {
        URL.revokeObjectURL(pdfUrl);
      }
    };
  }, [pdfUrl]);

  useEffect(() => {
    return () => {
      signingAbortRef.current?.abort();
    };
  }, []);

  const viewerSummary = useMemo(() => {
    if (!caps.canView || !isRealDocument) return null;
    return summaryQuery.data ?? null;
  }, [caps.canView, isRealDocument, summaryQuery.data]);

  const effectiveState: DocumentWorkflowStatus =
    viewerSummary?.signatureStatus.lifecycleState ??
    activeVersionRecord?.lifecycleState ??
    document.status;

  const isHistoricalVersion = Boolean(
    isRealDocument &&
      ((latestVersion &&
        effectiveVersionId &&
        effectiveVersionId !== latestVersion.versionId) ||
        viewerSummary?.signatureStatus.isLatestVersion === false)
  );

  const isVersionSealed =
    effectiveState === 'SIGNED' ||
    effectiveState === 'ARCHIVED' ||
    effectiveState === 'DEEP_ARCHIVED' ||
    Boolean(activeVersionRecord?.immutableSealed);

  const latestState = latestVersion?.lifecycleState ?? effectiveState;
  const isLatestVersionSealed =
    latestState === 'SIGNED' ||
    latestState === 'ARCHIVED' ||
    latestState === 'DEEP_ARCHIVED' ||
    Boolean(latestVersion?.immutableSealed);

  useEffect(() => {
    recordRecentDocument({
      ...document,
      status: effectiveState,
      confidentiality: effectiveConfidentiality,
      versionId: effectiveVersionId ?? document.versionId,
      currentVersionNumber:
        activeVersionRecord?.versionNumber ?? document.currentVersionNumber,
    });
  }, [
    document,
    effectiveState,
    effectiveConfidentiality,
    effectiveVersionId,
    activeVersionRecord?.versionNumber,
  ]);

  const canUploadNewVersionHere = Boolean(
    isRealDocument &&
      !isLatestVersionSealed &&
      policy.canCreateDocuments &&
      document.canAcceptNewVersion !== false
  );

  // 4. Consulta de firmantes elegibles cuando se abre "+ Solicitar firma"
  const eligibleSignersQuery = useQuery({
    queryKey: ['eligible-signers', effectiveVersionId],
    enabled: Boolean(
      isRealDocument &&
        isRequestSignOpen &&
        effectiveVersionId &&
        !isHistoricalVersion &&
        !isVersionSealed
    ),
    retry: false,
    queryFn: () =>
      documentViewerService.getEligibleSigners(
        effectiveVersionId as string,
        effectiveConfidentiality
      ),
  });

  const filteredEligibleSigners = useMemo(() => {
    const list = eligibleSignersQuery.data ?? [];
    return list.filter((signer) => signer.eligibleRoles.includes(requestedRole));
  }, [eligibleSignersQuery.data, requestedRole]);

  const invalidateAllDocumentCaches = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({
        queryKey: ['document-viewer-summary', document.documentId],
      }),
      queryClient.invalidateQueries({
        queryKey: ['document-pdf-blob', document.documentId],
      }),
      queryClient.invalidateQueries({
        queryKey: ['document-versions', document.documentId],
      }),
      queryClient.invalidateQueries({
        queryKey: ['record-document', document.documentId],
      }),
      queryClient.invalidateQueries({ queryKey: ['expedient-documents'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard-documents'] }),
      queryClient.invalidateQueries({ queryKey: organizationQueryKeys.all }),
    ]);
  }, [queryClient, document.documentId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isUploadNewVersionOpen && !isTraceabilityOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, isUploadNewVersionOpen, isTraceabilityOpen]);

  const handleSelectVersion = (nextVersionId: string) => {
    if (nextVersionId === effectiveVersionId) return;
    setActiveVersionId(nextVersionId);
    setActionFeedback(null);
    setRejectingSlotId(null);
    setRejectionReason('');
    setIsRequestSignOpen(false);
    setSelectedAssigneeId('');
  };

  const handleDownload = async () => {
    if (!caps.canDownload) return;
    setDownloadFeedback(null);

    if (!isRealDocument || !effectiveVersionId) {
      setDownloadFeedback(`Descarga habilitada para ${document.documentCode}.`);
      return;
    }

    setIsDownloading(true);
    try {
      const blob = await documentViewerService.getDocumentContentBlob(
        document.documentId,
        effectiveVersionId,
        true,
        effectiveConfidentiality
      );
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      const versionSuffix = activeVersionRecord
        ? `-v${activeVersionRecord.versionNumber}`
        : '';
      anchor.download = `${document.documentCode}${versionSuffix}.pdf`;
      window.document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      const message =
        err instanceof ApiError
          ? err.userMessage
          : 'No se pudo descargar el documento en este momento.';
      setDownloadFeedback(message);
    } finally {
      setIsDownloading(false);
    }
  };

  const handleSignWithDnie = async (
    targetSlot?: SignatureSlotEvaluationResource | null
  ) => {
    if (
      !isRealDocument ||
      !effectiveVersionId ||
      isHistoricalVersion ||
      isVersionSealed ||
      signingPhase !== 'IDLE'
    ) {
      return;
    }

    setActionFeedback(null);

    // 1. Verificar disponibilidad del agente local KILLAgent y lector/tarjeta DNIe 3.0
    let liveStatus = isKillAgentConnected ? await queryHardwareStatus() : null;
    if (!isKillAgentConnected || !liveStatus) {
      liveStatus = await retryConnection();
    }

    if (!liveStatus) {
      setActionFeedback({
        tone: 'error',
        message:
          'El agente de escritorio KILLAgent no está disponible en este equipo. Ábrelo y vuelve a intentarlo.',
      });
      return;
    }

    if (!liveStatus.readerPresent) {
      setActionFeedback({
        tone: 'error',
        message:
          'No se detecta ninguna lectora de tarjetas inteligentes conectada en tu equipo.',
      });
      return;
    }

    if (!liveStatus.cardPresent) {
      setActionFeedback({
        tone: 'warning',
        message:
          'Inserta tu DNIe 3.0 en la lectora para firmar electrónicamente este documento.',
      });
      return;
    }

    // 2. Obtener la huella exacta vigente de esta versión antes de invocar al chip
    const versionsRefresh = await versionsQuery.refetch();
    const freshList = versionsRefresh.data ?? sortedVersionsAsc;
    const freshVersion =
      freshList.find((v) => v.versionId === effectiveVersionId) ??
      activeVersionRecord;
    const activeDocHash = freshVersion?.hashSha256?.trim();

    if (!activeDocHash || !/^[0-9a-f]{64}$/i.test(activeDocHash)) {
      setActionFeedback({
        tone: 'error',
        message:
          'No se pudo obtener la huella digital vigente del documento para firmar.',
      });
      return;
    }

    signingAbortRef.current?.abort();
    const signingAbortController = new AbortController();
    signingAbortRef.current = signingAbortController;
    const { signal } = signingAbortController;

    setSigningTargetSlotId(targetSlot?.slotId ?? null);
    setSigningPhase('WAITING_PIN');

    try {
      // M3 Fail-Closed Paso 1: Consultar certificado FIR (No Repudio, ranura 1) precargado en KILLAgent
      let signingCert = await getSigningCertificate();
      if (signal.aborted) {
        throw new DOMException('Operación cancelada en KILLAgent.', 'AbortError');
      }

      let signerCertificatePem = signingCert?.certificatePem?.trim() || null;

      // M3 Fail-Closed Paso 2: Si KILLAgent fue reiniciado a mitad de sesión y idplug-pkcs11.dll
      // bloquea lecturas PKCS#11 sin PIN (certificatePem === null), ejecutar re-autenticación con
      // signingIntent Ed25519 del backend para que KILLAgent autentique con PIN y precargue el certificado FIR.
      if (!signerCertificatePem) {
        await authService.executeHardwarePinReauth(signAuthChallenge, {
          timeoutMs: 31_500,
          operationTitle: 'Precarga de Certificado de Firma DNIe',
          operationDescription:
            'Ingrese el PIN de su DNIe para habilitar su certificado digital de No Repudio (FIR) antes de preparar la firma PAdES.',
          signal,
        });
        if (signal.aborted) {
          throw new DOMException('Operación cancelada en KILLAgent.', 'AbortError');
        }

        signingCert = await getSigningCertificate();
        if (signal.aborted) {
          throw new DOMException('Operación cancelada en KILLAgent.', 'AbortError');
        }
        signerCertificatePem = signingCert?.certificatePem?.trim() || null;
      }

      // M3 Fail-Closed Paso 3: Si aun así certificatePem sigue ausente, abortar sin llamar jamás a /signatures/prepare
      if (!signerCertificatePem) {
        throw new Error(
          'No se pudo recuperar el certificado de firma digital (No Repudio) de su DNIe 3.0. Verifique que el certificado de firma esté activo en su tarjeta e inténtelo nuevamente.'
        );
      }

      const preparePayload: PrepareDigitalSignatureRequest = {
        slotId: targetSlot?.slotId ?? null,
        signerCertificatePem,
      };
      const prepared = await documentViewerService.prepareDigitalSignature(
        effectiveVersionId,
        preparePayload,
        effectiveConfidentiality
      );
      if (signal.aborted) {
        throw new DOMException('Operación cancelada en KILLAgent.', 'AbortError');
      }

      const resolvedSlotId = prepared.slotId ?? targetSlot?.slotId ?? null;
      const digestToSign = prepared.preparedDocumentHash || activeDocHash;

      const signedDigest = await signDocumentDigest({
        slotId: resolvedSlotId ?? effectiveVersionId,
        documentHash: digestToSign,
        documentTitle: document.title,
        signerRole: targetSlot?.signatureRole ?? 'APPROVER',
        ...(prepared.signingIntent ? { signingIntent: prepared.signingIntent } : {}),
      });
      if (signal.aborted) {
        throw new DOMException('Operación cancelada en KILLAgent.', 'AbortError');
      }

      setSigningPhase('SUBMITTING');

      const updatedSummary = await documentViewerService.executeDigitalSignature(
        effectiveVersionId,
        {
          slotId: resolvedSlotId,
          certificateDni: signedDigest.certificateDni,
          documentHash: signedDigest.documentHash || digestToSign,
          signatureValue: signedDigest.signatureValue,
          signerSubjectDn: signedDigest.signerSubjectDn,
          certificateSerialNumber: signedDigest.certificateSerialNumber,
          clientCertificatePem: signedDigest.clientCertificatePem,
        },
        effectiveConfidentiality
      );

      await invalidateAllDocumentCaches();

      const completed = updatedSummary.signatureStatus.lifecycleState === 'SIGNED';
      setActionFeedback({
        tone: 'success',
        message: completed
          ? 'Firma electrónica registrada y verificada correctamente. El documento ya muestra el sello institucional.'
          : `Tu firma electrónica fue registrada correctamente. Quedan ${updatedSummary.signatureStatus.pendingSlots} firma(s) pendiente(s) en esta versión.`,
      });
    } catch (err: unknown) {
      const formatted = formatKillAgentError(err);
      setActionFeedback(formatted);
    } finally {
      if (signingAbortRef.current === signingAbortController) {
        signingAbortRef.current = null;
      }
      setSigningPhase('IDLE');
      setSigningTargetSlotId(null);
    }
  };

  const handleCreateSignatureSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveVersionId || isHistoricalVersion || isVersionSealed) return;

    setActionFeedback(null);
    setIsCreatingSlot(true);

    try {
      await documentViewerService.createSignatureSlot(
        effectiveVersionId,
        {
          signatureRole: requestedRole,
          assignedUserId: selectedAssigneeId ? selectedAssigneeId : null,
        },
        effectiveConfidentiality
      );

      await invalidateAllDocumentCaches();
      setIsRequestSignOpen(false);
      setSelectedAssigneeId('');
      setActionFeedback({
        tone: 'success',
        message: 'Solicitud de firma agregada correctamente a esta versión.',
      });
    } catch (err: unknown) {
      setActionFeedback({
        tone: 'error',
        message:
          err instanceof ApiError
            ? err.userMessage
            : 'No se pudo agregar el espacio de firma solicitado.',
      });
    } finally {
      setIsCreatingSlot(false);
    }
  };

  const handleRejectSlot = async (slotId: string) => {
    if (!effectiveVersionId || isHistoricalVersion || isVersionSealed) return;
    const trimmedReason = rejectionReason.trim();
    if (!trimmedReason) {
      setActionFeedback({
        tone: 'warning',
        message: 'Ingresa un motivo claro antes de confirmar el rechazo.',
      });
      return;
    }

    setActionFeedback(null);
    setIsRejectingSlot(true);

    try {
      await documentViewerService.rejectSignatureSlot(
        effectiveVersionId,
        slotId,
        { rejectionReason: trimmedReason },
        effectiveConfidentiality
      );
      await invalidateAllDocumentCaches();
      setRejectingSlotId(null);
      setRejectionReason('');
      setActionFeedback({
        tone: 'warning',
        message:
          'El espacio de firma ha sido rechazado y registrado en el historial.',
      });
    } catch (err: unknown) {
      setActionFeedback({
        tone: 'error',
        message:
          err instanceof ApiError
            ? err.userMessage
            : 'No se pudo registrar el rechazo de firma.',
      });
    } finally {
      setIsRejectingSlot(false);
    }
  };

  const noVersionsUploadedError =
    isRealDocument &&
    versionsQuery.isSuccess &&
    sortedVersionsAsc.length === 0
      ? 'Este documento aún no tiene una versión PDF cargada para visualizar.'
      : null;

  const loading =
    isRealDocument &&
    caps.canView &&
    (versionsQuery.isLoading ||
      (Boolean(effectiveVersionId) &&
        (summaryQuery.isLoading || pdfBlobQuery.isLoading)));

  const queryError =
    versionsQuery.error ?? summaryQuery.error ?? pdfBlobQuery.error ?? null;

  const errorMessage = useMemo(() => {
    if (!isRealDocument) {
      return 'El identificador del documento no corresponde a un registro válido del sistema.';
    }
    if (!caps.canView) {
      return (
        caps.restrictionReason ||
        'No cuenta con permisos suficientes para visualizar este documento.'
      );
    }
    if (noVersionsUploadedError) {
      return noVersionsUploadedError;
    }
    if (queryError) {
      return queryError instanceof ApiError
        ? queryError.userMessage
        : 'Ocurrió un error al cargar el documento y sus verificaciones.';
    }
    return null;
  }, [isRealDocument, caps.canView, caps.restrictionReason, noVersionsUploadedError, queryError]);

  const signatureStatus = viewerSummary?.signatureStatus ?? null;
  const firstEligiblePendingSlot = useMemo(
    () =>
      signatureStatus?.slots.find(
        (s) => s.status === 'PENDING' && s.canCurrentUserSign
      ) ?? null,
    [signatureStatus]
  );

  const canAdHocDirectSign = Boolean(
    signatureStatus &&
      signatureStatus.totalSlots === 0 &&
      policy.canSignDocuments
  );

  const canTriggerPrimarySign = Boolean(
    isRealDocument &&
      !isHistoricalVersion &&
      !isVersionSealed &&
      caps.canView &&
      effectiveVersionId &&
      (signatureStatus?.currentUserCanSign || canAdHocDirectSign)
  );

  const canManageSignatureRequests = Boolean(
    isRealDocument &&
      !isHistoricalVersion &&
      !isVersionSealed &&
      caps.canView &&
      effectiveVersionId &&
      (policy.canCreateDocuments ||
        policy.canReviewDocuments ||
        policy.canSignDocuments ||
        policy.hasFullSecurityClearance)
  );

  const canRejectSlots = Boolean(
    !isHistoricalVersion &&
      !isVersionSealed &&
      (policy.canReviewDocuments ||
        policy.canSignDocuments ||
        policy.hasFullSecurityClearance)
  );

  const activeVersionNumber =
    activeVersionRecord?.versionNumber ??
    signatureStatus?.versionNumber ??
    document.currentVersionNumber ??
    1;
  const latestVersionNumber =
    latestVersion?.versionNumber ??
    document.currentVersionNumber ??
    activeVersionNumber;

  const overallVerdict: IntegrityVerdict =
    viewerSummary?.integrityComparison.overallVerdict ?? 'INTACT';

  const bannerConfig = (() => {
    if (overallVerdict === 'TAMPERED') {
      return {
        bg: 'bg-rose-700 border-rose-600',
        title: 'Posible alteración detectada en el documento',
        subtitle:
          viewerSummary?.integrityComparison.overallSummary ||
          'Se detectaron diferencias al verificar la integridad del archivo.',
        icon: (
          <ShieldAlert className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
        ),
      };
    }
    if (effectiveState === 'SIGNED') {
      return {
        bg: 'bg-emerald-700 border-emerald-600',
        title: 'Documento firmado electrónicamente y verificado',
        subtitle:
          overallVerdict === 'INTACT'
            ? 'Documento íntegro y sin alteraciones'
            : 'Firmado electrónicamente · Con observaciones en verificación',
        icon: (
          <ShieldCheck className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
        ),
      };
    }
    if (effectiveState === 'PENDING_SIGNATURE') {
      return {
        bg: 'bg-amber-600 border-amber-500',
        title: 'Documento pendiente de firma',
        subtitle: signatureStatus?.currentUserCanSign
          ? 'Tienes una firma pendiente asignada en este documento'
          : 'En espera de las firmas electrónicas correspondientes',
        icon: <Clock className="w-5 h-5 text-white shrink-0" aria-hidden="true" />,
      };
    }
    if (effectiveState === 'IN_REVIEW') {
      return {
        bg: 'bg-blue-700 border-blue-600',
        title: 'Documento en revisión',
        subtitle: 'El documento se encuentra en etapa de revisión técnica.',
        icon: (
          <FileText className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
        ),
      };
    }
    return {
      bg: 'bg-slate-700 border-slate-600',
      title: 'Documento en borrador',
      subtitle: 'Versión preliminar sujeta a cambios antes de su aprobación.',
      icon: (
        <FileText className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
      ),
    };
  })();

  const layers = viewerSummary
    ? [
        viewerSummary.integrityComparison.storageVsVersionLayer,
        viewerSummary.integrityComparison.versionVsSignatureLayer,
        viewerSummary.integrityComparison.auditTrailHmacLayer,
      ]
    : [];

  const versionUploadTarget: VersionUploadTarget | null = isRealDocument
    ? {
        documentId: document.documentId,
        documentCode: document.documentCode,
        title: document.title,
        currentVersionNumber: latestVersionNumber,
        confidentiality: latestVersion?.confidentiality ?? effectiveConfidentiality,
      }
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-viewer-title"
      className="fixed inset-0 z-50 flex flex-col bg-slate-900 text-slate-100"
    >
      {/* 1. Banner de Estado Superior */}
      <div
        className={`px-4 sm:px-6 py-2.5 border-b flex flex-wrap items-center justify-between gap-3 ${bannerConfig.bg}`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-white/15 flex items-center justify-center shrink-0">
            {bannerConfig.icon}
          </div>
          <div className="min-w-0">
            <div className="text-[13.5px] font-bold text-white leading-tight truncate">
              {bannerConfig.title}
            </div>
            <div className="text-[11.5px] text-white/90 truncate">
              {bannerConfig.subtitle}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isRealDocument && caps.canView && (
            <button
              type="button"
              onClick={() => setIsTraceabilityOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <History className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Trazabilidad</span>
            </button>
          )}

          {canTriggerPrimarySign && (
            <button
              type="button"
              onClick={() => void handleSignWithDnie(firstEligiblePendingSlot)}
              disabled={signingPhase !== 'IDLE' || versionsQuery.isFetching}
              className="px-3.5 py-1.5 rounded-lg bg-slate-950 hover:bg-slate-900 disabled:opacity-60 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              {signingPhase !== 'IDLE' ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {signingPhase === 'WAITING_PIN'
                  ? 'Esperando PIN en KILLAgent...'
                  : signingPhase === 'SUBMITTING'
                    ? 'Registrando firma...'
                    : 'Firmar con DNIe'}
              </span>
            </button>
          )}

          {canUploadNewVersionHere && (
            <button
              type="button"
              onClick={() => setIsUploadNewVersionOpen(true)}
              className="px-3 py-1.5 rounded-lg bg-white/15 hover:bg-white/25 text-white border border-white/25 text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Subir nueva versión</span>
            </button>
          )}

          {caps.canDownload && (
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={isDownloading}
              className="px-3.5 py-1.5 rounded-lg bg-white text-slate-900 hover:bg-slate-100 disabled:opacity-60 text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isDownloading ? 'Descargando...' : 'Descargar Documento'}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* 2. Barra de Herramientas del Documento + Selector de Versiones */}
      <div className="px-4 sm:px-6 py-2.5 bg-slate-950/90 border-b border-slate-800 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="px-2.5 py-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 text-[12.5px] font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-4 h-4" aria-hidden="true" />
              <span>Volver</span>
            </button>

            <div className="h-5 w-px bg-slate-800 hidden sm:block" />

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[12px] font-bold text-slate-300">
                  {document.documentCode}
                </span>
                <span className="text-slate-600 hidden sm:inline">—</span>
                <h2
                  id="doc-viewer-title"
                  className="text-[13.5px] font-semibold text-white truncate max-w-[380px]"
                >
                  {document.title}
                </h2>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
                    CONFIDENTIALITY_BADGE_STYLES[effectiveConfidentiality]
                  }`}
                >
                  <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>{CONFIDENTIALITY_LABELS[effectiveConfidentiality]}</span>
                </span>

                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
                    WORKFLOW_BADGE_STYLES[effectiveState]
                  }`}
                >
                  {WORKFLOW_STATUS_LABELS[effectiveState]}
                </span>

                {document.expedientCode && (
                  <span className="text-[11px] text-slate-400 ml-1">
                    Expediente {document.expedientCode}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Controles de Zoom + Usuario Actual */}
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="inline-flex items-center rounded-lg bg-slate-900 border border-slate-800 p-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(60, z - 15))}
                aria-label="Alejar documento"
                className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="px-2 text-[11.5px] font-semibold text-slate-200 tabular-nums min-w-[46px] text-center">
                {zoom}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(180, z + 15))}
                aria-label="Acercar documento"
                className="p-1.5 rounded-md text-slate-300 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(100)}
                className="px-2 py-1 text-[11px] font-medium text-slate-400 hover:text-white transition-colors cursor-pointer border-l border-slate-800"
              >
                Ajustar
              </button>
            </div>

            <div className="hidden md:inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-800 text-[12px]">
              <User className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              <span className="font-semibold text-slate-200">
                {session?.fullName || session?.username || 'Usuario'}
              </span>
              {session?.documentNumber && (
                <span className="text-[11px] text-slate-400">
                  DNI {session.documentNumber}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Selector Interactivo de Versiones */}
        {isRealDocument && sortedVersionsAsc.length > 0 && (
          <div className="pt-2 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 mr-1">
                <History className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Versiones:</span>
              </span>

              {sortedVersionsAsc.map((ver) => {
                const isSelected = ver.versionId === effectiveVersionId;
                const isLatest = latestVersion?.versionId === ver.versionId;
                const stateLabel =
                  WORKFLOW_STATUS_LABELS[ver.lifecycleState] ?? ver.lifecycleState;

                return (
                  <button
                    key={ver.versionId}
                    type="button"
                    onClick={() => handleSelectVersion(ver.versionId)}
                    title={`${ver.originalFileName} · ${formatDateTimeEs(ver.createdAt)}`}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11.5px] font-semibold transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-blue-600/25 border-blue-500 text-white shadow-2xs'
                        : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    <span className="font-mono">v{ver.versionNumber}</span>
                    <span
                      className={`px-1.5 py-0.2 rounded border text-[10px] font-semibold ${
                        VERSION_PILL_STATE_STYLES[ver.lifecycleState]
                      }`}
                    >
                      {stateLabel}
                    </span>
                    {isLatest && (
                      <span className="text-[10px] font-bold text-emerald-300">
                        · Vigente
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {activeVersionRecord && (
              <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                <span className="truncate max-w-[240px] text-slate-300 font-medium">
                  {activeVersionRecord.originalFileName}
                </span>
                <span>·</span>
                <span>{formatDateTimeEs(activeVersionRecord.createdAt)}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Banner de Advertencia por Versión Histórica */}
      {isHistoricalVersion && (
        <div className="px-4 sm:px-6 py-2 bg-amber-950/90 border-b border-amber-700/70 text-amber-100 flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex items-center gap-2 min-w-0">
            <AlertTriangle
              className="w-4 h-4 text-amber-300 shrink-0"
              aria-hidden="true"
            />
            <span>
              Estás visualizando una versión histórica (v{activeVersionNumber}). Las
              nuevas firmas y cambios solo pueden aplicarse sobre la versión vigente (v
              {latestVersionNumber}).
            </span>
          </div>
          {latestVersion && (
            <button
              type="button"
              onClick={() => handleSelectVersion(latestVersion.versionId)}
              className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11.5px] transition-colors cursor-pointer shrink-0"
            >
              Ir a versión vigente
            </button>
          )}
        </div>
      )}

      {/* 3. Área Principal: Lienzo del Documento + Barra Lateral Derecha */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
        {/* Columna Central del Visor PDF */}
        <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Banner Anti-Genuine PDF Forgeries (A1–A3 / Shadow) — No descartable */}
          {viewerSummary?.visualForgeryWarnings &&
            viewerSummary.visualForgeryWarnings.length > 0 && (
              <div
                role="alert"
                className="bg-rose-950 border-b-2 border-rose-500 text-rose-50 px-4 sm:px-6 py-3 shrink-0 shadow-md"
              >
                <div className="flex items-start gap-3">
                  <div className="w-8 h-8 rounded-lg bg-rose-600/30 border border-rose-400/50 flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldAlert
                      className="w-4.5 h-4.5 text-rose-200"
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-2">
                    <div>
                      <div className="text-[13px] font-bold text-white flex flex-wrap items-center gap-2">
                        <span>
                          Alerta de Seguridad: Riesgo de falsificación visual / modificación post-firma
                        </span>
                        <span className="px-2 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold uppercase tracking-wider">
                          {viewerSummary.visualForgeryWarnings.length}{' '}
                          {viewerSummary.visualForgeryWarnings.length === 1
                            ? 'hallazgo'
                            : 'hallazgos'}
                        </span>
                      </div>
                      <p className="text-[11.5px] text-rose-200 mt-0.5">
                        El análisis forense del servidor detectó anomalías estructurales compatibles con vectores de alteración PDF (A1–A3 / Shadow). Verifica el documento original antes de confiar en su contenido visual.
                      </p>
                    </div>

                    <ul className="space-y-1.5 max-h-36 overflow-y-auto pr-1">
                      {viewerSummary.visualForgeryWarnings.map((warning, idx) => (
                        <li
                          key={`${warning.vectorCode}-${warning.fieldName ?? 'doc'}-${idx}`}
                          className="rounded-lg bg-rose-900/70 border border-rose-500/50 px-3 py-2 text-[11.5px] flex flex-wrap items-start gap-2"
                        >
                          <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] shrink-0">
                            {warning.vectorCode}
                          </span>
                          {warning.severity && (
                            <span className="font-bold px-1.5 py-0.5 rounded bg-rose-950 border border-rose-400/40 text-rose-200 text-[10px] uppercase shrink-0">
                              {warning.severity}
                            </span>
                          )}
                          {warning.pageNumber !== null &&
                            warning.pageNumber !== undefined && (
                              <span className="font-semibold text-rose-100 shrink-0">
                                Pág. {warning.pageNumber}
                              </span>
                            )}
                          {warning.fieldName && (
                            <span className="font-mono text-[11px] text-rose-200 shrink-0">
                              Campo: {warning.fieldName}
                            </span>
                          )}
                          <span className="text-rose-50 leading-snug">
                            {warning.message}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            )}

          {/* Lienzo Central del PDF */}
          <div className="flex-1 bg-slate-800/95 relative overflow-auto flex items-start justify-center p-4 sm:p-6">
          {loading ? (
            <div className="my-auto flex flex-col items-center gap-3 text-slate-300">
              <RefreshCw className="w-7 h-7 animate-spin text-blue-400" />
              <p className="text-[13.5px] font-medium">
                Cargando documento y verificaciones...
              </p>
            </div>
          ) : errorMessage ? (
            <div className="my-auto max-w-md w-full rounded-2xl bg-white text-slate-800 border border-rose-200 shadow-xl p-6 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5 text-rose-600" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-[15px] font-bold text-slate-900">
                    No es posible mostrar el documento
                  </h3>
                  <p className="mt-1 text-[13px] text-slate-600 leading-relaxed">
                    {errorMessage}
                  </p>
                </div>
              </div>

              {caps.canView && (
                <div className="pt-2 flex justify-end">
                  <button
                    type="button"
                    onClick={() => {
                      void versionsQuery.refetch();
                      void summaryQuery.refetch();
                      void pdfBlobQuery.refetch();
                    }}
                    className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reintentar</span>
                  </button>
                </div>
              )}
            </div>
          ) : pdfUrl ? (
            <div
              className="relative bg-white rounded-lg shadow-2xl overflow-hidden border border-slate-700/50 transition-all"
              style={{
                width: `${
                  Math.min(100, Math.round((820 * zoom) / 100)) === 100
                    ? 820 * (zoom / 100)
                    : Math.round((820 * zoom) / 100)
                }px`,
                maxWidth: '100%',
                height: `${Math.round((1060 * zoom) / 100)}px`,
                minHeight: '640px',
              }}
            >
              <iframe
                key={pdfUrl}
                title={`Visor de ${document.title} v${activeVersionNumber}`}
                src={`${pdfUrl}#toolbar=0&navpanes=0&view=FitH`}
                className="w-full h-full border-0 bg-white"
              />

              <DocumentWatermarkOverlay
                fullName={session?.fullName || ''}
                username={session?.username || ''}
                documentNumber={session?.documentNumber || ''}
                documentCode={document.documentCode}
                expedientCode={document.expedientCode}
                confidentiality={effectiveConfidentiality}
              />
            </div>
          ) : (
            <div className="my-auto max-w-md w-full rounded-2xl bg-white text-slate-800 border border-slate-200 shadow-xl p-6 text-center space-y-2">
              <FileText className="w-8 h-8 text-slate-400 mx-auto" aria-hidden="true" />
              <h3 className="text-[15px] font-bold text-slate-900">
                Documento binario no disponible
              </h3>
              <p className="text-[13px] text-slate-600">
                No se encontró un archivo PDF asociado a esta versión en el almacenamiento
                institucional.
              </p>
            </div>
          )}
          </div>
        </div>

        {/* Barra Lateral Derecha: Detalle y Verificación */}
        <aside className="w-full lg:w-[400px] xl:w-[430px] bg-slate-50 text-slate-800 border-t lg:border-t-0 lg:border-l border-slate-200 overflow-y-auto p-4 space-y-3.5 shrink-0">
          <div className="flex items-center justify-between gap-2 pb-1">
            <div>
              <h3 className="text-[15px] font-bold text-slate-900">
                Detalle y Verificación · v{activeVersionNumber}
              </h3>
              <p className="text-[11.5px] text-slate-500">
                Firmas electrónicas, vigencia e integridad documental
              </p>
            </div>
            {viewerSummary && (
              <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-700 shrink-0">
                {viewerSummary.signatureStatus.totalSlots === 0
                  ? 'Sin firmas requeridas'
                  : `${viewerSummary.signatureStatus.completedSlots}/${viewerSummary.signatureStatus.totalSlots} firmas`}
              </span>
            )}
          </div>

          {downloadFeedback && (
            <div className="rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-[12px] text-blue-900">
              {downloadFeedback}
            </div>
          )}

          {actionFeedback && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-[12px] flex items-start justify-between gap-2 ${
                actionFeedback.tone === 'success'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                  : actionFeedback.tone === 'warning'
                    ? 'border-amber-200 bg-amber-50 text-amber-900'
                    : 'border-rose-200 bg-rose-50 text-rose-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {actionFeedback.tone === 'success' ? (
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : actionFeedback.tone === 'warning' ? (
                  <AlertTriangle
                    className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <XCircle
                    className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <span>{actionFeedback.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setActionFeedback(null)}
                aria-label="Cerrar notificación"
                className="text-slate-500 hover:text-slate-800 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Tarjeta 1: Firmas y Autorización */}
          <section className="rounded-xl bg-white border border-slate-200 p-4 space-y-3 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileCheck2 className="w-4 h-4 text-blue-600" aria-hidden="true" />
                <h4 className="text-[13px] font-bold text-slate-900">
                  Firmas y Autorización
                </h4>
              </div>

              <div className="flex items-center gap-2">
                {canManageSignatureRequests && (
                  <button
                    type="button"
                    onClick={() => setIsRequestSignOpen((prev) => !prev)}
                    className="px-2.5 py-1 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    <span>Solicitar firma</span>
                  </button>
                )}
              </div>
            </div>

            {/* Formulario Inline "+ Solicitar firma" */}
            {isRequestSignOpen && canManageSignatureRequests && (
              <form
                onSubmit={(e) => void handleCreateSignatureSlot(e)}
                className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2.5 text-[12px]"
              >
                <div className="font-bold text-slate-900">
                  Agregar espacio de firma
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Rol requerido
                  </label>
                  <select
                    value={requestedRole}
                    onChange={(e) => {
                      const nextRole = e.target.value as SignatureRole;
                      setRequestedRole(nextRole);
                      const stillEligible = (eligibleSignersQuery.data ?? []).some(
                        (s) =>
                          s.userId === selectedAssigneeId &&
                          s.eligibleRoles.includes(nextRole)
                      );
                      if (!stillEligible) {
                        setSelectedAssigneeId('');
                      }
                    }}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-[12px] text-slate-800 outline-none focus:border-blue-500"
                  >
                    {REQUEST_SIGNATURE_ROLE_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Responsable asignado
                  </label>
                  <select
                    value={selectedAssigneeId}
                    onChange={(e) => setSelectedAssigneeId(e.target.value)}
                    disabled={eligibleSignersQuery.isLoading}
                    className="w-full h-9 px-2.5 rounded-lg border border-slate-200 bg-white text-[12px] text-slate-800 outline-none focus:border-blue-500 disabled:opacity-60"
                  >
                    <option value="">
                      Cualquier firmante autorizado del área
                    </option>
                    {filteredEligibleSigners.map((signer) => (
                      <option key={signer.userId} value={signer.userId}>
                        {signer.fullName} · {signer.businessProfileName} (DNI{' '}
                        {signer.dni})
                      </option>
                    ))}
                  </select>
                  {eligibleSignersQuery.isLoading && (
                    <p className="mt-1 text-[11px] text-slate-500">
                      Cargando firmantes autorizados...
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setIsRequestSignOpen(false);
                      setSelectedAssigneeId('');
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[11.5px] font-semibold text-slate-700 cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={isCreatingSlot}
                    className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[11.5px] font-semibold cursor-pointer"
                  >
                    {isCreatingSlot ? 'Agregando...' : 'Agregar espacio de firma'}
                  </button>
                </div>
              </form>
            )}

            {/* Estado de espera de PIN en KILLAgent */}
            {signingPhase !== 'IDLE' && (
              <div className="rounded-xl border border-blue-300 bg-blue-50 px-3.5 py-3 text-[12px] text-blue-950 space-y-2">
                <div className="flex items-center gap-2 font-bold">
                  <KeyRound
                    className="w-4 h-4 text-blue-700 shrink-0"
                    aria-hidden="true"
                  />
                  <span>
                    {signingPhase === 'WAITING_PIN'
                      ? 'Confirma tu PIN del DNIe en la ventana segura de KILLAgent...'
                      : 'Validando y estampando firma en el documento...'}
                  </span>
                </div>
                {signingPhase === 'WAITING_PIN' && (
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => {
                        signingAbortRef.current?.abort();
                        cancelActiveOperation();
                      }}
                      className="px-2.5 py-1 rounded-md border border-blue-300 bg-white hover:bg-blue-100 text-[11px] font-semibold text-blue-900 cursor-pointer"
                    >
                      Cancelar firma
                    </button>
                  </div>
                )}
              </div>
            )}

            {viewerSummary ? (
              <>
                <div
                  className={`rounded-lg border px-3 py-2.5 text-[12px] ${
                    viewerSummary.signatureStatus.currentUserCanSign &&
                    !isHistoricalVersion
                      ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-semibold">
                      {isHistoricalVersion
                        ? 'Versión histórica solo lectura'
                        : viewerSummary.signatureStatus.totalSlots === 0
                          ? 'Sin espacios de firma previos'
                          : viewerSummary.signatureStatus.currentUserCanSign
                            ? 'Autorizado para firmar'
                            : 'Estado de autorización'}
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {viewerSummary.signatureStatus.totalSlots === 0
                        ? 'Sin firmas requeridas'
                        : `${viewerSummary.signatureStatus.pendingSlots} pendiente(s)`}
                    </span>
                  </div>

                  <p className="mt-0.5 text-[11.5px] leading-relaxed">
                    {isHistoricalVersion
                      ? `Esta versión (v${activeVersionNumber}) fue reemplazada por v${latestVersionNumber}.`
                      : viewerSummary.signatureStatus.currentUserEligibilityReason ||
                        (viewerSummary.signatureStatus.totalSlots === 0
                          ? canAdHocDirectSign
                            ? 'Puedes aplicar una firma ejecutiva directa con tu DNIe sobre esta versión.'
                            : 'Este documento no requiere firmas electrónicas en esta versión.'
                          : 'Sin observaciones.')}
                  </p>

                  {/* Estado de hardware + Botón principal "Firmar con DNIe" */}
                  {canTriggerPrimarySign && (
                    <div className="mt-2.5 pt-2.5 border-t border-slate-200/80 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span
                          className={`font-medium ${
                            isCardReady
                              ? 'text-emerald-700'
                              : isKillAgentConnected
                                ? 'text-amber-700'
                                : 'text-rose-700'
                          }`}
                        >
                          {!isKillAgentConnected
                            ? 'KILLAgent desconectado en este equipo'
                            : !hardwareStatus.readerPresent
                              ? 'Lectora de tarjetas no detectada'
                              : !hardwareStatus.cardPresent
                                ? 'Inserta tu DNIe 3.0 en la lectora'
                                : 'DNIe 3.0 detectado y listo para firmar'}
                        </span>
                        {!isKillAgentConnected && (
                          <button
                            type="button"
                            onClick={() => void retryConnection()}
                            className="text-blue-700 font-semibold hover:underline cursor-pointer"
                          >
                            Reconectar
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          void handleSignWithDnie(firstEligiblePendingSlot)
                        }
                        disabled={signingPhase !== 'IDLE' || versionsQuery.isFetching}
                        className="w-full py-2 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
                      >
                        {signingPhase !== 'IDLE' ? (
                          <RefreshCw
                            className="w-3.5 h-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>
                          {signingPhase === 'WAITING_PIN'
                            ? 'Confirma tu PIN en KILLAgent...'
                            : signingPhase === 'SUBMITTING'
                              ? 'Registrando firma...'
                              : 'Firmar con DNIe'}
                        </span>
                      </button>
                    </div>
                  )}
                </div>

                {/* Lista de Espacios de Firma */}
                {viewerSummary.signatureStatus.totalSlots === 0 ? null : viewerSummary
                    .signatureStatus.slots.length === 0 ? (
                  <p className="text-[12px] text-slate-500">
                    Sin espacios de firma registrados en esta versión.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {viewerSummary.signatureStatus.slots.map((slot, index) => {
                      const slotMeta = SLOT_STATUS_META[slot.status];
                      const canActOnThisSlot =
                        !isHistoricalVersion &&
                        !isVersionSealed &&
                        slot.status === 'PENDING' &&
                        slot.canCurrentUserSign;
                      const isThisSlotSigning =
                        signingPhase !== 'IDLE' &&
                        signingTargetSlotId === slot.slotId;
                      const isRejectFormOpen =
                        Boolean(slot.slotId) && rejectingSlotId === slot.slotId;

                      return (
                        <div
                          key={slot.slotId || `${slot.anchorTag}-${index}`}
                          className="rounded-lg border border-slate-200/90 bg-slate-50/70 px-3 py-2.5 text-[12px] space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900">
                                {slot.assignedUserFullName ||
                                  (slot.assignedUserDni
                                    ? `DNI ${slot.assignedUserDni}`
                                    : 'Firmante asignado')}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {SIGNATURE_ROLE_LABELS[slot.signatureRole] ||
                                  slot.signatureRole}
                                {slot.assignedUserDni
                                  ? ` · DNI ${slot.assignedUserDni}`
                                  : ''}
                              </div>
                            </div>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10.5px] font-semibold shrink-0 ${slotMeta.badgeClass}`}
                            >
                              {slotMeta.label}
                            </span>
                          </div>

                          {slot.status === 'PENDING' && slot.eligibilityReason && (
                            <p className="text-[11px] text-slate-500 leading-snug">
                              {slot.eligibilityReason}
                            </p>
                          )}

                          {slot.signatureDate && (
                            <div className="text-[11px] text-slate-500">
                              Firmado el {formatDateTimeEs(slot.signatureDate)}
                              {slot.hasTsaTimestamp
                                ? ' · Con sello de tiempo oficial'
                                : ''}
                            </div>
                          )}

                          {canActOnThisSlot && (
                            <div className="flex flex-wrap items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() => void handleSignWithDnie(slot)}
                                disabled={
                                  signingPhase !== 'IDLE' ||
                                  versionsQuery.isFetching
                                }
                                className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                              >
                                {isThisSlotSigning ? (
                                  <RefreshCw
                                    className="w-3 h-3 animate-spin"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <PenLine className="w-3 h-3" aria-hidden="true" />
                                )}
                                <span>Firmar ahora</span>
                              </button>

                              {canRejectSlots && slot.slotId && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectingSlotId(
                                      isRejectFormOpen ? null : slot.slotId
                                    );
                                    setRejectionReason('');
                                  }}
                                  disabled={signingPhase !== 'IDLE'}
                                  className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-60 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer"
                                >
                                  <XCircle className="w-3 h-3" aria-hidden="true" />
                                  <span>Rechazar</span>
                                </button>
                              )}
                            </div>
                          )}

                          {isRejectFormOpen && slot.slotId && (
                            <div className="rounded-lg border border-rose-200 bg-white p-2.5 space-y-2">
                              <label className="block text-[11px] font-semibold text-rose-900">
                                Motivo del rechazo *
                              </label>
                              <textarea
                                rows={2}
                                value={rejectionReason}
                                onChange={(e) => setRejectionReason(e.target.value)}
                                placeholder="Indica brevemente por qué se rechaza esta firma..."
                                className="w-full p-2 rounded-md border border-slate-200 text-[11.5px] text-slate-800 focus:border-rose-400 outline-none resize-none"
                              />
                              <div className="flex items-center justify-end gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRejectingSlotId(null);
                                    setRejectionReason('');
                                  }}
                                  className="px-2.5 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-[11px] font-semibold text-slate-700 cursor-pointer"
                                >
                                  Cancelar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleRejectSlot(slot.slotId!)}
                                  disabled={
                                    isRejectingSlot || !rejectionReason.trim()
                                  }
                                  className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  {isRejectingSlot
                                    ? 'Rechazando...'
                                    : 'Confirmar rechazo'}
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            ) : (
              <p className="text-[12px] text-slate-400">
                Sin información de firmas disponible.
              </p>
            )}
          </section>

          {/* Tarjeta 1B: Firmas Embebidas Verificadas en Servidor */}
          {viewerSummary && (
            <section className="rounded-xl bg-white border border-slate-200 p-4 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-blue-600" aria-hidden="true" />
                  <h4 className="text-[13px] font-bold text-slate-900">
                    Firmas Verificadas en Servidor
                  </h4>
                </div>
                <span className="px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-[10.5px] font-bold text-slate-700">
                  {viewerSummary.embeddedSignatures?.length ?? 0} PDF
                </span>
              </div>

              {!viewerSummary.embeddedSignatures ||
              viewerSummary.embeddedSignatures.length === 0 ? (
                <p className="text-[11.5px] text-slate-500">
                  No se detectaron firmas digitales embebidas en el archivo PDF de esta versión.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {viewerSummary.embeddedSignatures.map((sig, idx) => (
                    <div
                      key={`${sig.fieldName || 'sig'}-${sig.signerSerialNumber || idx}`}
                      className="rounded-lg border border-slate-200/90 bg-slate-50/70 p-3 text-[12px] space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {sig.signerCommonName || 'Firmante no especificado'}
                          </div>
                          <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5">
                            {sig.signerDni && (
                              <span className="font-mono font-semibold text-slate-700">
                                DNI {sig.signerDni}
                              </span>
                            )}
                            {sig.signerSerialNumber && (
                              <span className="font-mono text-slate-500 truncate max-w-[180px]">
                                Serie: {sig.signerSerialNumber}
                              </span>
                            )}
                          </div>
                        </div>
                        {sig.padesProfile && (
                          <span className="px-2 py-0.5 rounded bg-blue-50 border border-blue-200 text-blue-700 font-mono text-[10px] font-bold shrink-0">
                            {sig.padesProfile}
                          </span>
                        )}
                      </div>

                      <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        {sig.fieldName && (
                          <span className="font-mono text-slate-600">
                            Campo: {sig.fieldName}
                          </span>
                        )}
                        {sig.subFilter && <span>· {sig.subFilter}</span>}
                        {sig.signingTime && (
                          <span>· {formatDateTimeEs(sig.signingTime)}</span>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
                            sig.signatureCryptographicallyValid
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {sig.signatureCryptographicallyValid ? (
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <XCircle className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>
                            {sig.signatureCryptographicallyValid
                              ? 'Firma criptográfica válida'
                              : 'Firma criptográfica inválida'}
                          </span>
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
                            sig.byteRangeCoversWholeDocument
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-rose-50 text-rose-700 border-rose-200'
                          }`}
                        >
                          {sig.byteRangeCoversWholeDocument ? (
                            <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>
                            {sig.byteRangeCoversWholeDocument
                              ? '/ByteRange cubre todo el PDF'
                              : '/ByteRange parcial (modificación posterior)'}
                          </span>
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
                            sig.hasRfc3161Timestamp
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {sig.hasRfc3161Timestamp
                              ? 'Sello TSA RFC 3161'
                              : 'Sin sello TSA'}
                          </span>
                        </span>

                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
                            sig.hasDssValidationData
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : 'bg-slate-100 text-slate-600 border-slate-200'
                          }`}
                        >
                          <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                          <span>
                            {sig.hasDssValidationData ? 'Datos /DSS (LTV)' : 'Sin /DSS'}
                          </span>
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* Tarjeta 2: Vigencia de Certificados y Documento */}
          <section className="rounded-xl bg-white border border-slate-200 p-4 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <h4 className="text-[13px] font-bold text-slate-900">
                Vigencia de Certificados y Documento
              </h4>
            </div>

            {viewerSummary ? (
              <div className="space-y-3 text-[12px]">
                <div className="rounded-lg border border-slate-200/80 bg-slate-50/60 p-3 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700">
                      Vigencia del documento
                    </span>
                    <span
                      className={`px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
                        DOCUMENT_VALIDITY_LABELS[
                          viewerSummary.documentValidity.status
                        ].badgeClass
                      }`}
                    >
                      {
                        DOCUMENT_VALIDITY_LABELS[
                          viewerSummary.documentValidity.status
                        ].label
                      }
                    </span>
                  </div>
                  <p className="text-[11.5px] text-slate-600">
                    {viewerSummary.documentValidity.message}
                  </p>
                  {viewerSummary.documentValidity.retentionExpiryDate && (
                    <div className="text-[11px] text-slate-500">
                      Conservación hasta:{' '}
                      <strong>
                        {formatDateOnlyEs(
                          viewerSummary.documentValidity.retentionExpiryDate
                        )}
                      </strong>
                    </div>
                  )}
                </div>

                {viewerSummary.certificateValidities.length === 0 ? (
                  <p className="text-[11.5px] text-slate-500">
                    Aún no hay certificados digitales registrados en esta versión.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {viewerSummary.certificateValidities.map((cert, idx) => {
                      const certMeta = CERTIFICATE_VALIDITY_LABELS[cert.status];
                      return (
                        <div
                          key={cert.serialNumber || idx}
                          className="rounded-lg border border-slate-200/80 p-3 space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 truncate">
                              {extractCommonName(cert.subjectDn)}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-full border text-[10.5px] font-semibold shrink-0 ${certMeta.badgeClass}`}
                            >
                              {certMeta.label}
                            </span>
                          </div>
                          {cert.issuerDn && (
                            <div className="text-[11px] text-slate-500 truncate">
                              Emisor: {extractCommonName(cert.issuerDn)}
                            </div>
                          )}
                          {(cert.notBefore || cert.notAfter) && (
                            <div className="text-[11px] text-slate-500">
                              Válido: {formatDateOnlyEs(cert.notBefore)} —{' '}
                              {formatDateOnlyEs(cert.notAfter)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[12px] text-slate-400">
                Sin información de vigencia disponible.
              </p>
            )}
          </section>

          {/* Tarjeta 3: Sello de Tiempo Oficial */}
          <section className="rounded-xl bg-white border border-slate-200 p-4 space-y-2.5 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Clock className="w-4 h-4 text-blue-600" aria-hidden="true" />
                <h4 className="text-[13px] font-bold text-slate-900">
                  Sello de Tiempo Oficial
                </h4>
              </div>
              {viewerSummary && (
                <span
                  className={`px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${
                    TSA_STATUS_LABELS[viewerSummary.tsaStatus.status].badgeClass
                  }`}
                >
                  {TSA_STATUS_LABELS[viewerSummary.tsaStatus.status].label}
                </span>
              )}
            </div>

            {viewerSummary ? (
              <div className="space-y-1.5 text-[12px]">
                <div className="flex items-center justify-between gap-2 text-slate-600">
                  <span>Proveedor:</span>
                  <span className="font-semibold text-slate-900">
                    {cleanProviderName(viewerSummary.tsaStatus.providerName)}
                  </span>
                </div>
                {viewerSummary.tsaStatus.officialTsaTime && (
                  <div className="flex items-center justify-between gap-2 text-slate-600">
                    <span>Fecha oficial:</span>
                    <span className="font-semibold text-slate-900">
                      {formatDateTimeEs(viewerSummary.tsaStatus.officialTsaTime)}
                    </span>
                  </div>
                )}
                <p className="text-[11.5px] text-slate-500 pt-0.5">
                  {viewerSummary.tsaStatus.message}
                </p>
              </div>
            ) : (
              <p className="text-[12px] text-slate-400">
                Sin información de sello de tiempo disponible.
              </p>
            )}
          </section>

          {/* Tarjeta 4: Integridad Documental */}
          <section className="rounded-xl bg-white border border-slate-200 p-4 space-y-3 shadow-2xs">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <h4 className="text-[13px] font-bold text-slate-900">
                Integridad Documental
              </h4>
            </div>

            {viewerSummary ? (
              <div className="space-y-2.5 text-[12px]">
                <div
                  className={`rounded-lg border px-3 py-2.5 ${
                    INTEGRITY_VERDICT_META[
                      viewerSummary.integrityComparison.overallVerdict
                    ].cardClass
                  }`}
                >
                  <div className="font-bold">
                    {
                      INTEGRITY_VERDICT_META[
                        viewerSummary.integrityComparison.overallVerdict
                      ].label
                    }
                  </div>
                  <p className="mt-0.5 text-[11.5px] opacity-90">
                    {viewerSummary.integrityComparison.overallSummary}
                  </p>
                </div>

                <div className="space-y-1.5">
                  {layers.map((layer) => {
                    const isIntact = layer.status === 'INTACT';
                    const isTampered = layer.status === 'TAMPERED';
                    return (
                      <div
                        key={layer.layerName}
                        className="rounded-lg border border-slate-200/80 px-3 py-2 flex items-start gap-2.5"
                      >
                        {isIntact ? (
                          <CheckCircle2
                            className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        ) : isTampered ? (
                          <ShieldAlert
                            className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertTriangle
                            className="w-4 h-4 text-amber-600 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                        )}
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-800">
                            {LAYER_FRIENDLY_LABELS[layer.layerName] ||
                              layer.layerName}
                          </div>
                          <p className="text-[11.5px] text-slate-600 leading-snug">
                            {layer.summary}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="text-[12px] text-slate-400">
                Sin información de integridad disponible.
              </p>
            )}
          </section>
        </aside>
      </div>

      {/* 4. Pie de Página */}
      <footer className="bg-white border-t border-slate-200 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-slate-700">
        <div className="flex items-center gap-2 text-[12px] text-slate-600">
          <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
          <span>
            Documento resguardado en bóveda inmutable. Todos los accesos quedan
            registrados.
          </span>
        </div>

        <div className="flex items-center gap-2">
          {caps.canDownload && (
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={isDownloading}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-60 text-[12px] font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
              <span>Descargar Documento</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Cerrar Visor</span>
          </button>
        </div>
      </footer>

      {/* Modal de Subida de Nueva Versión */}
      <UploadDocumentModal
        isOpen={isUploadNewVersionOpen}
        versionTarget={versionUploadTarget}
        onClose={() => setIsUploadNewVersionOpen(false)}
        onUploaded={(createdVersion) => {
          setIsUploadNewVersionOpen(false);
          if (createdVersion?.versionId) {
            setActiveVersionId(createdVersion.versionId);
            setIsRequestSignOpen(false);
            setRejectingSlotId(null);
            setRejectionReason('');
            setActionFeedback({
              tone: 'success',
              message: `Versión v${createdVersion.versionNumber} cargada correctamente. Estás visualizando la nueva versión vigente.`,
            });
          }
        }}
      />

      {/* Modal de Trazabilidad Forense del Documento */}
      <DocumentTraceabilityModal
        document={
          isTraceabilityOpen
            ? {
                ...document,
                confidentiality: effectiveConfidentiality,
              }
            : null
        }
        onClose={() => setIsTraceabilityOpen(false)}
      />
    </div>
  );
};
