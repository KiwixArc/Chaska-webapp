import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileText,
  Hash,
  History,
  Link2,
  Lock,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
  XCircle,
} from 'lucide-react';
import React, { useEffect, useMemo } from 'react';
import { ApiError } from '../../../core/api/apiError';
import { documentViewerService, isUuid } from '../services/documentViewerService';
import type {
  AssignedDocumentItem,
  DocumentConfidentiality,
  DocumentTraceabilityEventResource,
} from '../types/documents.types';

export interface DocumentTraceabilityModalProps {
  document: AssignedDocumentItem | null;
  onClose: () => void;
}

const CONFIDENTIALITY_LABELS: Record<DocumentConfidentiality, string> = {
  PUBLIC: 'Público',
  INTERNAL: 'Interno',
  CONFIDENTIAL: 'Confidencial',
  RESTRICTED: 'Restringido',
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
    second: '2-digit',
  });
}

function truncateHash(value: string | null | undefined, head = 12, tail = 8): string {
  if (!value) return '—';
  const trimmed = value.trim();
  if (trimmed.length <= head + tail + 3) return trimmed;
  return `${trimmed.slice(0, head)}…${trimmed.slice(-tail)}`;
}

function formatActionPayload(payload: string | null | undefined): string {
  if (!payload || !payload.trim()) return 'Sin detalles adicionales registrados.';
  const trimmed = payload.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed: unknown = JSON.parse(trimmed);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const entries = Object.entries(parsed as Record<string, unknown>)
          .filter(([, v]) => v !== null && v !== undefined && String(v).trim() !== '')
          .map(([k, v]) => `${k}: ${typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
        if (entries.length > 0) {
          return entries.join(' · ');
        }
      }
    } catch {
      // No es JSON estricto, retornar texto original
    }
  }
  return trimmed;
}

function getSeverityBadge(severity: string | null | undefined): {
  label: string;
  className: string;
} {
  const normalized = (severity || '').toUpperCase();
  if (normalized === 'CRITICAL' || normalized === 'HIGH' || normalized === 'ERROR') {
    return {
      label: normalized || 'ALTA',
      className: 'bg-rose-50 text-rose-700 border-rose-200',
    };
  }
  if (normalized === 'WARNING' || normalized === 'MEDIUM' || normalized === 'WARN') {
    return {
      label: normalized,
      className: 'bg-amber-50 text-amber-800 border-amber-200',
    };
  }
  return {
    label: normalized || 'INFO',
    className: 'bg-slate-100 text-slate-600 border-slate-200',
  };
}

function getOutcomeBadge(outcome: string | null | undefined): {
  label: string;
  className: string;
  tone: 'success' | 'error' | 'warning';
} {
  const normalized = (outcome || '').toUpperCase();
  if (normalized === 'SUCCESS' || normalized === 'OK' || normalized === 'ALLOWED') {
    return {
      label: normalized === 'SUCCESS' ? 'Exitoso' : normalized,
      className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      tone: 'success',
    };
  }
  if (
    normalized === 'DENIED' ||
    normalized === 'FAILURE' ||
    normalized === 'FAILED' ||
    normalized === 'ERROR' ||
    normalized === 'BLOCKED'
  ) {
    return {
      label: normalized === 'DENIED' ? 'Denegado' : normalized === 'FAILURE' || normalized === 'FAILED' ? 'Fallido' : normalized,
      className: 'bg-rose-50 text-rose-700 border-rose-200',
      tone: 'error',
    };
  }
  return {
    label: normalized || 'Registrado',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    tone: 'warning',
  };
}

function resolveTraceabilityError(err: unknown): {
  title: string;
  message: string;
  isStepUpOrForbidden: boolean;
} {
  if (err instanceof ApiError) {
    if (err.status === 428) {
      return {
        title: 'Validación de PIN DNIe requerida',
        message:
          err.userMessage ||
          'Este documento es restringido y requiere confirmar su PIN en KILLAgent para consultar su trazabilidad.',
        isStepUpOrForbidden: true,
      };
    }
    if (err.status === 403) {
      return {
        title: 'Acceso restringido a la trazabilidad',
        message:
          err.userMessage ||
          'No cuenta con permisos suficientes para consultar el historial de auditoría de este documento.',
        isStepUpOrForbidden: true,
      };
    }
    return {
      title: 'No se pudo cargar la trazabilidad',
      message: err.userMessage,
      isStepUpOrForbidden: false,
    };
  }
  if (err instanceof Error) {
    return {
      title: 'No se pudo cargar la trazabilidad',
      message: err.message,
      isStepUpOrForbidden: false,
    };
  }
  return {
    title: 'No se pudo cargar la trazabilidad',
    message: 'Ocurrió un error inesperado al consultar el registro forense del documento.',
    isStepUpOrForbidden: false,
  };
}

/**
 * Modal de trazabilidad forense del documento (`GET /api/v1/documents/{documentId}/audit-trail`).
 * Muestra eventos cronológicos, actor, resultado, firma HMAC truncada y verificación de cadena.
 */
export const DocumentTraceabilityModal: React.FC<DocumentTraceabilityModalProps> = ({
  document,
  onClose,
}) => {
  const isRealDoc = Boolean(document && isUuid(document.documentId));

  useEffect(() => {
    if (!document) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [document, onClose]);

  const auditTrailQuery = useQuery<DocumentTraceabilityEventResource[]>({
    queryKey: ['document-audit-trail', document?.documentId, document?.confidentiality],
    enabled: Boolean(document && isRealDoc),
    retry: false,
    queryFn: () =>
      documentViewerService.getDocumentAuditTrail(
        document!.documentId,
        document!.confidentiality,
        200
      ),
  });

  const events = useMemo(() => auditTrailQuery.data ?? [], [auditTrailQuery.data]);

  const chainSummary = useMemo(() => {
    if (events.length === 0) {
      return { verified: 0, broken: 0, unverified: 0 };
    }
    let verified = 0;
    let broken = 0;
    let unverified = 0;
    for (const ev of events) {
      if (ev.chainVerified === true) verified += 1;
      else if (ev.chainVerified === false) broken += 1;
      else unverified += 1;
    }
    return { verified, broken, unverified };
  }, [events]);

  if (!document) return null;

  const errorInfo = auditTrailQuery.error
    ? resolveTraceabilityError(auditTrailQuery.error)
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="doc-traceability-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-950/70 backdrop-blur-[2px] p-3 sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden text-slate-800">
        {/* Cabecera */}
        <header className="px-5 py-4 bg-slate-950 text-white border-b border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center shrink-0">
              <History className="w-4 h-4 text-blue-300" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-[11px] font-bold px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-200">
                  {document.documentCode}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 border border-slate-700">
                  <Lock className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>{CONFIDENTIALITY_LABELS[document.confidentiality]}</span>
                </span>
              </div>
              <h2
                id="doc-traceability-title"
                className="mt-1 text-[15px] font-bold text-white truncate"
              >
                Trazabilidad Forense · {document.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void auditTrailQuery.refetch()}
              disabled={!isRealDoc || auditTrailQuery.isFetching}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-50 border border-slate-700 text-slate-200 text-[12px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${auditTrailQuery.isFetching ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>Recargar</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana de trazabilidad"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Resumen de cadena HMAC */}
        {isRealDoc && !auditTrailQuery.isLoading && !errorInfo && events.length > 0 && (
          <div className="px-5 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[12px] shrink-0">
            <div className="flex items-center gap-2 text-slate-700 font-medium">
              <Activity className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <span>
                <strong>{events.length}</strong>{' '}
                {events.length === 1 ? 'evento registrado' : 'eventos registrados'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {chainSummary.broken > 0 ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-50 border border-rose-200 text-rose-800 text-[11px] font-bold">
                  <ShieldAlert className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                  <span>
                    Alerta de cadena HMAC: {chainSummary.broken} registro(s) no verificado(s)
                  </span>
                </span>
              ) : chainSummary.verified > 0 ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                  <span>Cadena HMAC íntegra ({chainSummary.verified} verificados)</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-semibold">
                  <Link2 className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span>Registros de auditoría listados</span>
                </span>
              )}
            </div>
          </div>
        )}

        {/* Contenido principal */}
        <div className="flex-1 overflow-y-auto p-5 bg-slate-50/50">
          {!isRealDoc ? (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-center space-y-2">
              <AlertTriangle
                className="w-7 h-7 text-amber-600 mx-auto"
                aria-hidden="true"
              />
              <h3 className="text-[14px] font-bold text-slate-900">
                Documento sin identificador UUID persistido
              </h3>
              <p className="text-[12.5px] text-slate-600 max-w-md mx-auto">
                No es posible consultar la línea de tiempo forense para este elemento.
              </p>
            </div>
          ) : auditTrailQuery.isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-600">
              <RefreshCw className="w-7 h-7 animate-spin text-blue-600" />
              <p className="text-[13px] font-medium">
                Consultando línea de tiempo forense e integridad HMAC...
              </p>
            </div>
          ) : errorInfo ? (
            <div className="rounded-xl border border-rose-200 bg-white p-6 shadow-2xs max-w-lg mx-auto my-6 space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-5 h-5 text-rose-600" aria-hidden="true" />
                </div>
                <div>
                  <h3 className="text-[14.5px] font-bold text-slate-900">
                    {errorInfo.title}
                  </h3>
                  <p className="mt-1 text-[12.5px] text-slate-600 leading-relaxed">
                    {errorInfo.message}
                  </p>
                </div>
              </div>
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={() => void auditTrailQuery.refetch()}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Reintentar consulta</span>
                </button>
              </div>
            </div>
          ) : events.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-2">
              <FileText className="w-8 h-8 text-slate-300 mx-auto" aria-hidden="true" />
              <h3 className="text-[14px] font-bold text-slate-800">
                Sin eventos registrados para este documento
              </h3>
              <p className="text-[12.5px] text-slate-500 max-w-md mx-auto">
                Aún no existen registros de trazabilidad almacenados en la bitácora de auditoría.
              </p>
            </div>
          ) : (
            <ol className="relative border-l-2 border-slate-200 ml-3 space-y-4">
              {events.map((ev, index) => {
                const outcomeMeta = getOutcomeBadge(ev.outcome);
                const severityMeta = getSeverityBadge(ev.severity);
                const isChainVerified = ev.chainVerified === true;
                const isChainBroken = ev.chainVerified === false;

                return (
                  <li key={`${String(ev.logId)}-${index}`} className="ml-5 relative">
                    {/* Nodo de línea de tiempo */}
                    <span
                      className={`absolute -left-[29px] top-4 w-3.5 h-3.5 rounded-full border-2 border-white shadow-2xs ${
                        outcomeMeta.tone === 'success'
                          ? 'bg-emerald-500'
                          : outcomeMeta.tone === 'error'
                            ? 'bg-rose-500'
                            : 'bg-amber-500'
                      }`}
                      aria-hidden="true"
                    />

                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-2.5">
                      {/* Cabecera del evento */}
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[13.5px] font-bold text-slate-900">
                              {ev.eventTypeName || ev.eventTypeCode}
                            </span>
                            {ev.eventTypeCode && (
                              <span className="font-mono text-[10.5px] px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600">
                                {ev.eventTypeCode}
                              </span>
                            )}
                            {ev.category && (
                              <span className="text-[10.5px] px-2 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 font-semibold">
                                {ev.category}
                              </span>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                              <span>{formatDateTimeEs(ev.timestamp)}</span>
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <User className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                              <span className="font-medium text-slate-700">
                                {ev.actorDisplayName || ev.actorId || 'Sistema'}
                              </span>
                            </span>
                            {ev.ipAddress && (
                              <span className="font-mono text-[11px] text-slate-500">
                                IP {ev.ipAddress}
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                          <span
                            className={`px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${severityMeta.className}`}
                          >
                            {severityMeta.label}
                          </span>
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${outcomeMeta.className}`}
                          >
                            {outcomeMeta.tone === 'success' ? (
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                            ) : outcomeMeta.tone === 'error' ? (
                              <XCircle className="w-3 h-3" aria-hidden="true" />
                            ) : (
                              <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                            )}
                            <span>{outcomeMeta.label}</span>
                          </span>
                        </div>
                      </div>

                      {/* Descripción / ActionPayload */}
                      <p className="text-[12px] text-slate-700 leading-relaxed bg-slate-50/80 border border-slate-100 rounded-lg px-3 py-2 break-words">
                        {formatActionPayload(ev.actionPayload)}
                      </p>

                      {/* Metadatos forenses HMAC y Hash */}
                      <div className="pt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 border-t border-slate-100">
                        <div className="flex flex-wrap items-center gap-3">
                          {ev.rowSignature && (
                            <span
                              className="inline-flex items-center gap-1 font-mono"
                              title={`Firma HMAC: ${ev.rowSignature}`}
                            >
                              <Hash className="w-3 h-3 text-slate-400" aria-hidden="true" />
                              <span>HMAC: {truncateHash(ev.rowSignature, 10, 8)}</span>
                            </span>
                          )}
                          {ev.fileHash && (
                            <span
                              className="inline-flex items-center gap-1 font-mono"
                              title={`SHA-256 archivo: ${ev.fileHash}`}
                            >
                              <FileText className="w-3 h-3 text-slate-400" aria-hidden="true" />
                              <span>SHA-256: {truncateHash(ev.fileHash, 10, 6)}</span>
                            </span>
                          )}
                        </div>

                        <div>
                          {isChainVerified ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-[10.5px]">
                              <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                              <span>Cadena verificada</span>
                            </span>
                          ) : isChainBroken ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 font-semibold text-[10.5px]">
                              <ShieldAlert className="w-3 h-3" aria-hidden="true" />
                              <span>Cadena no íntegra</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 font-medium text-[10.5px]">
                              <Link2 className="w-3 h-3" aria-hidden="true" />
                              <span>Log #{ev.logId}</span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Pie del Modal */}
        <footer className="px-5 py-3 bg-white border-t border-slate-200 flex items-center justify-between gap-3 text-[11.5px] text-slate-500 shrink-0">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>Registro inmutable encadenado por HMAC-SHA256 (ISO 15489 / Zero Trust).</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12px] font-semibold cursor-pointer"
          >
            Cerrar
          </button>
        </footer>
      </div>
    </div>
  );
};
