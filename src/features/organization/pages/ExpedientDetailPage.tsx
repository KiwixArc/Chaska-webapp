import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Archive,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Eye,
  FilePlus2,
  FileText,
  FileUp,
  FolderOpen,
  History,
  Lock,
  PenLine,
  Search,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../../core/api/apiError';
import { CONFIDENTIALITY_META } from '../../../core/auth/policyCatalog';
import { useAuthorizationPolicy } from '../../../core/auth/useAuthorizationPolicy';
import { useKillAgent } from '../../../core/hardware/KillAgentProvider';
import { DocumentTraceabilityModal } from '../../documents/components/DocumentTraceabilityModal';
import { DocumentViewerModal } from '../../documents/components/DocumentViewerModal';
import { UploadDocumentModal } from '../../documents/components/UploadDocumentModal';
import type {
  AssignedDocumentItem,
  DocumentLifecycleState,
  RecordDocumentResource,
} from '../../documents/types/documents.types';
import {
  formatDocumentDateEs,
  resolveDocumentSignatureBadge,
  toAssignedDocumentItem,
} from '../../documents/utils/documentMappers';
import { recordRecentDocument } from '../../documents/utils/recentDocumentsStorage';
import {
  organizationQueryKeys,
  useExpedientDetail,
  useExpedientDocuments,
} from '../hooks/useOrganizationQueries';
import { organizationService } from '../services/organizationService';

const DOCUMENT_STATE_META: Record<
  DocumentLifecycleState,
  { label: string; badgeClass: string }
> = {
  DRAFT: {
    label: 'Borrador',
    badgeClass: 'bg-slate-100 border-slate-300 text-slate-700',
  },
  IN_REVIEW: {
    label: 'En Revisión',
    badgeClass: 'bg-blue-50 border-blue-200 text-blue-700',
  },
  PENDING_SIGNATURE: {
    label: 'Pendiente de Firma',
    badgeClass: 'bg-amber-50 border-amber-200 text-amber-800',
  },
  SIGNED: {
    label: 'Firmado',
    badgeClass: 'bg-emerald-50 border-emerald-200 text-emerald-700',
  },
  ARCHIVED: {
    label: 'Archivado',
    badgeClass: 'bg-slate-100 border-slate-300 text-slate-700',
  },
  DEEP_ARCHIVED: {
    label: 'Archivo Histórico',
    badgeClass: 'bg-slate-100 border-slate-300 text-slate-700',
  },
};

function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Página de detalle de un Expediente institucional (`/expedientes/:expedientId`).
 *
 * Lista los documentos custodiados en el expediente con su estado de ciclo de vida, nivel de
 * confidencialidad y progreso de firmas. Habilita la carga de nuevos PDFs ({@link UploadDocumentModal}),
 * el cierre del expediente, y la apertura directa del visor PKI ({@link DocumentViewerModal}) mediante
 * selección o query param `?doc=<documentId>`.
 */
export const ExpedientDetailPage: React.FC = () => {
  const { expedientId } = useParams<{ expedientId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const policy = useAuthorizationPolicy();
  const { isCardReady } = useKillAgent();

  const {
    data: expedient,
    isLoading: isLoadingExpedient,
    error: expedientError,
  } = useExpedientDetail(expedientId);

  const {
    data: documents = [],
    isLoading: isLoadingDocuments,
    error: documentsError,
  } = useExpedientDocuments(expedientId);

  const [localSearch, setLocalSearch] = useState('');
  const [isUploadOpen, setIsUploadOpen] = useState(
    () => searchParams.get('upload') === '1'
  );
  const [versionTargetDoc, setVersionTargetDoc] =
    useState<RecordDocumentResource | null>(null);
  const [viewerDoc, setViewerDoc] = useState<AssignedDocumentItem | null>(null);
  const [traceabilityDoc, setTraceabilityDoc] =
    useState<AssignedDocumentItem | null>(null);
  const [contextualBanner, setContextualBanner] = useState<string | null>(null);

  const canCloseExpedient =
    policy.canReviewDocuments || policy.canSignDocuments;

  const filteredDocuments = useMemo(() => {
    const query = localSearch.trim().toLowerCase();
    if (!query) return documents;
    return documents.filter((doc) => {
      const title = doc.metadata?.title || '';
      const summary = doc.metadata?.semanticSummary || '';
      const fileName = doc.metadata?.originalFileName || '';
      return (
        doc.documentCode.toLowerCase().includes(query) ||
        title.toLowerCase().includes(query) ||
        summary.toLowerCase().includes(query) ||
        fileName.toLowerCase().includes(query)
      );
    });
  }, [documents, localSearch]);

  const handleCloseUploadModal = () => {
    setIsUploadOpen(false);
    setVersionTargetDoc(null);
    if (searchParams.has('upload')) {
      const next = new URLSearchParams(searchParams);
      next.delete('upload');
      setSearchParams(next, { replace: true });
    }
  };

  const handleCloseExpedient = async () => {
    if (!expedient) return;
    try {
      await organizationService.closeExpedient(expedient.expedientId);
      await queryClient.invalidateQueries({ queryKey: organizationQueryKeys.all });
      setContextualBanner(`Expediente ${expedient.code} cerrado y archivado.`);
    } catch (err: unknown) {
      setContextualBanner(
        err instanceof ApiError
          ? err.userMessage
          : 'No se pudo cerrar el expediente.'
      );
    }
  };

  if (isLoadingExpedient) {
    return (
      <div className="space-y-6">
        <div className="h-7 w-80 rounded-lg bg-slate-200/70 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-28 rounded-xl bg-white border border-slate-200/80 animate-pulse"
            />
          ))}
        </div>
        <div className="h-64 rounded-xl bg-white border border-slate-200/80 animate-pulse" />
      </div>
    );
  }

  if (expedientError || !expedient) {
    const message =
      expedientError instanceof ApiError
        ? expedientError.userMessage
        : 'No se pudo cargar la información del expediente.';
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-6 shadow-2xs flex items-start gap-3">
        <AlertCircle
          className="w-5 h-5 text-rose-600 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">
            Error al consultar el expediente
          </h2>
          <p className="text-[13px] text-rose-700 mt-1">{message}</p>
          <button
            type="button"
            onClick={() => navigate('/departamentos')}
            className="mt-4 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-[12.5px] font-semibold cursor-pointer"
          >
            Volver a Departamentos
          </button>
        </div>
      </div>
    );
  }

  const isClosed = expedient.status === 'FINISHED';
  const confMeta = CONFIDENTIALITY_META[expedient.confidentialityLevel];
  const canUploadHere = !isClosed && policy.canCreateDocuments;

  return (
    <div className="space-y-6">
      {/* Breadcrumb + Cabecera */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <nav
            aria-label="Ruta del expediente"
            className="flex flex-wrap items-center gap-1.5 text-[12.5px] text-slate-500 mb-1.5"
          >
            <Link
              to="/departamentos"
              className="inline-flex items-center gap-1.5 hover:text-blue-600 transition-colors"
            >
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Departamentos</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <Link
              to={`/departamentos/${expedient.departmentId}`}
              className="hover:text-blue-600 transition-colors"
            >
              {expedient.departmentName}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <Link
              to={`/series/${expedient.documentSeriesId}`}
              className="hover:text-blue-600 transition-colors"
            >
              {expedient.seriesName}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span className="font-medium text-slate-700">{expedient.code}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center px-2.5 py-1 rounded bg-emerald-950 text-emerald-300 font-mono text-[12px] font-bold">
              {expedient.code}
            </span>
            <h1 className="text-[22px] sm:text-[25px] font-bold text-slate-900 tracking-tight">
              {expedient.title}
            </h1>
          </div>
          <p className="mt-1.5 text-[13.5px] text-slate-600 max-w-3xl">
            {expedient.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {!isClosed && canCloseExpedient && (
            <button
              type="button"
              onClick={() => void handleCloseExpedient()}
              className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <Archive className="w-4 h-4 text-slate-500" aria-hidden="true" />
              <span>Cerrar Expediente</span>
            </button>
          )}

          {canUploadHere && (
            <button
              type="button"
              onClick={() => {
                setVersionTargetDoc(null);
                setIsUploadOpen(true);
              }}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4" aria-hidden="true" />
              <span>+ Subir Documento PDF</span>
            </button>
          )}
        </div>
      </div>

      {contextualBanner && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-[12.5px] text-blue-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <span>{contextualBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setContextualBanner(null)}
            className="text-[11.5px] font-semibold text-blue-700 hover:underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Tarjeta de información del Expediente */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>Nivel de Acceso</span>
          </div>
          <div className="mt-2.5">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[12px] font-bold ${confMeta.badgeClass}`}
            >
              <Lock className="w-3 h-3" aria-hidden="true" />
              <span>{confMeta.label}</span>
            </span>
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1.5">
            Serie: {expedient.seriesCode}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <FolderOpen
              className="w-3.5 h-3.5 text-slate-400 shrink-0"
              aria-hidden="true"
            />
            <span>Estado del Expediente</span>
          </div>
          <div className="mt-2.5">
            <span
              className={`inline-flex items-center px-2.5 py-1 rounded-full border text-[12px] font-semibold ${
                isClosed
                  ? 'bg-slate-100 border-slate-300 text-slate-700'
                  : 'bg-blue-50 border-blue-200 text-blue-700'
              }`}
            >
              {isClosed ? 'Archivado / Cerrado' : 'En Tramitación'}
            </span>
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1.5">
            {isClosed
              ? 'No admite nuevas incorporaciones'
              : 'Abierto para gestión documental'}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <CalendarClock
              className="w-3.5 h-3.5 text-slate-400 shrink-0"
              aria-hidden="true"
            />
            <span>Vencimiento / Retención</span>
          </div>
          <div className="mt-2 text-[15px] font-bold text-slate-900">
            {formatDocumentDateEs(expedient.retentionExpiryDate)}
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1">
            Fecha límite de conservación
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <FileText
              className="w-3.5 h-3.5 text-slate-400 shrink-0"
              aria-hidden="true"
            />
            <span>Total de Documentos</span>
          </div>
          <div className="mt-2 text-[16px] font-bold text-slate-900 tabular-nums">
            {documents.length}{' '}
            {documents.length === 1 ? 'documento' : 'documentos'}
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1">
            En custodia electrónica
          </div>
        </div>
      </div>

      {/* Listado de Documentos del Expediente */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-blue-600" aria-hidden="true" />
            <h2 className="text-[15px] font-bold text-slate-900">
              Documentos del Expediente ({filteredDocuments.length})
            </h2>
          </div>

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder="Buscar documento por código, título o archivo..."
              className="h-9 pl-8 pr-3 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 outline-none w-64 sm:w-72"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          {documentsError ? (
            <div className="p-6 text-[13px] text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {documentsError instanceof ApiError
                  ? documentsError.userMessage
                  : 'No se pudieron cargar los documentos de este expediente.'}
              </span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5 whitespace-nowrap">Código</th>
                  <th className="py-3.5 px-4">Título del Documento</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Versión</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3.5 px-4">Firmas</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Nivel</th>
                  <th className="py-3.5 px-4">Archivo PDF</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {isLoadingDocuments ? (
                  <tr>
                    <td colSpan={8} className="py-10 px-5 text-center text-slate-500">
                      Cargando documentos del expediente...
                    </td>
                  </tr>
                ) : filteredDocuments.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 px-5 text-center">
                      <FileText
                        className="w-8 h-8 text-slate-300 mx-auto mb-2"
                        aria-hidden="true"
                      />
                      <div className="text-[13.5px] font-semibold text-slate-700">
                        Este expediente aún no tiene documentos PDF cargados.
                      </div>
                      {canUploadHere && (
                        <button
                          type="button"
                          onClick={() => {
                            setVersionTargetDoc(null);
                            setIsUploadOpen(true);
                          }}
                          className="mt-3 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <FilePlus2 className="w-4 h-4" aria-hidden="true" />
                          <span>+ Subir Primer Documento PDF</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredDocuments.map((doc) => {
                    const stateMeta =
                      DOCUMENT_STATE_META[doc.lifecycleState] ??
                      DOCUMENT_STATE_META.DRAFT;
                    const docConfMeta = CONFIDENTIALITY_META[doc.confidentiality];
                    const sigBadge = resolveDocumentSignatureBadge({
                      lifecycleState: doc.lifecycleState,
                      requiresSignature: doc.requiresSignature,
                      pendingSignaturesCount: doc.pendingSignaturesCount,
                      completedSignaturesCount: doc.completedSignaturesCount,
                      canCurrentUserSign: doc.canCurrentUserSign,
                      signersSummary: doc.signersSummary,
                    });
                    const latestVer =
                      doc.versions?.find((v) => v.versionId === doc.latestVersionId) ??
                      doc.versions?.[doc.versions.length - 1];
                    const fileName =
                      latestVer?.originalFileName ||
                      doc.metadata?.originalFileName ||
                      `${doc.documentCode}.pdf`;
                    const fileSize =
                      latestVer?.fileSizeBytes ?? doc.metadata?.fileSizeBytes;
                    const pageCount = doc.metadata?.pageCount;
                    const canUploadNewVersion =
                      canUploadHere && Boolean(doc.canAcceptNewVersion);

                    return (
                      <tr
                        key={doc.documentId}
                        className="hover:bg-slate-50/70 transition-colors"
                      >
                        <td className="py-4 px-5 whitespace-nowrap">
                          <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#131C2E] text-white font-mono text-[11px] font-bold">
                            {doc.documentCode}
                          </span>
                        </td>

                        <td className="py-4 px-4 max-w-[260px]">
                          <div className="font-semibold text-slate-900">
                            {doc.metadata?.title || doc.documentCode}
                          </div>
                          {doc.metadata?.semanticSummary && (
                            <div className="text-[11.5px] text-slate-500 line-clamp-1 mt-0.5">
                              {doc.metadata.semanticSummary}
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11.5px] font-bold text-slate-700">
                            v{doc.currentVersionNumber ?? 1}
                          </span>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${stateMeta.badgeClass}`}
                          >
                            {stateMeta.label}
                          </span>
                        </td>

                        <td className="py-4 px-4 max-w-[240px]">
                          <div className="flex flex-col items-start gap-1">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${sigBadge.badgeClass}`}
                            >
                              {sigBadge.tone === 'ready' && (
                                <PenLine className="w-3 h-3 shrink-0" aria-hidden="true" />
                              )}
                              <span>{sigBadge.label}</span>
                            </span>
                            {sigBadge.signersSummary && (
                              <span
                                className="text-[11px] text-slate-500 line-clamp-2 leading-snug"
                                title={sigBadge.signersSummary}
                              >
                                {sigBadge.signersSummary}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${docConfMeta.badgeClass}`}
                          >
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            <span>{docConfMeta.label}</span>
                          </span>
                        </td>

                        <td className="py-4 px-4">
                          <div className="text-[12px] font-medium text-slate-800 truncate max-w-[180px]">
                            {fileName}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {formatFileSize(fileSize)}
                            {pageCount ? ` · ${pageCount} ${pageCount === 1 ? 'pág.' : 'págs.'}` : ''}
                          </div>
                        </td>

                        <td className="py-4 px-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const item = toAssignedDocumentItem(doc);
                                recordRecentDocument(item);
                                setViewerDoc(item);
                              }}
                              className={`px-2.5 py-1.5 rounded-lg text-white text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                                doc.canCurrentUserSign
                                  ? 'bg-blue-600 hover:bg-blue-700'
                                  : 'bg-slate-900 hover:bg-slate-800'
                              }`}
                            >
                              {doc.canCurrentUserSign ? (
                                <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                              )}
                              <span>
                                {doc.canCurrentUserSign
                                  ? 'Firmar / Abrir'
                                  : 'Ver Documento'}
                              </span>
                            </button>

                            <button
                              type="button"
                              onClick={() => setTraceabilityDoc(toAssignedDocumentItem(doc))}
                              title="Ver trazabilidad forense del documento"
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <History className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                              <span>Trazabilidad</span>
                            </button>

                            {canUploadNewVersion && (
                              <button
                                type="button"
                                onClick={() => {
                                  setVersionTargetDoc(doc);
                                  setIsUploadOpen(true);
                                }}
                                className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Nueva versión</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Modal de Subida de PDF / Nueva Versión */}
      <UploadDocumentModal
        isOpen={isUploadOpen}
        expedient={expedient}
        existingDocument={versionTargetDoc}
        onUploaded={() => {
          const wasVersion = Boolean(versionTargetDoc);
          handleCloseUploadModal();
          setContextualBanner(
            wasVersion
              ? 'Nueva versión PDF registrada correctamente en el documento.'
              : 'Documento PDF cargado y registrado correctamente en el expediente.'
          );
        }}
        onClose={handleCloseUploadModal}
      />

      {/* Visor Real de PDF */}
      <DocumentViewerModal
        document={viewerDoc}
        versionId={viewerDoc?.versionId}
        isCardReady={isCardReady}
        onClose={() => setViewerDoc(null)}
      />

      {/* Pop-up de Trazabilidad Forense del Documento */}
      <DocumentTraceabilityModal
        document={traceabilityDoc}
        onClose={() => setTraceabilityDoc(null)}
      />
    </div>
  );
};
