import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Archive,
  Building2,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  FileSpreadsheet,
  FolderKanban,
  FolderOpen,
  Lock,
  Plus,
  Search,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../../core/api/apiError';
import { CONFIDENTIALITY_META } from '../../../core/auth/policyCatalog';
import { useAuthorizationPolicy } from '../../../core/auth/useAuthorizationPolicy';
import { NewExpedientModal } from '../components/NewExpedientModal';
import {
  organizationQueryKeys,
  useDocumentSeriesDetail,
  useSeriesExpedients,
} from '../hooks/useOrganizationQueries';
import { organizationService } from '../services/organizationService';
import { toDocumentSeriesItem } from '../utils/documentSeriesMapper';

type StatusFilter = 'ALL' | 'OPEN' | 'FINISHED';

function formatRetentionDateEs(value: string | null | undefined): string {
  if (!value) return 'Según calendario de conservación';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return parsed.toLocaleDateString('es-PE', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Página de detalle de una Serie Documental (`/series/:seriesId`).
 *
 * Muestra metadatos archivísticos ISO 15489 (código de serie, valor documental, plazo de retención),
 * filtra sus expedientes asociados por estado (`OPEN` / `FINISHED`) y búsqueda local, permite
 * abrir nuevos expedientes mediante {@link NewExpedientModal} y cerrar expedientes vigentes.
 */
export const DocumentSeriesDetailPage: React.FC = () => {
  const { seriesId } = useParams<{ seriesId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const policy = useAuthorizationPolicy();

  const {
    data: series,
    isLoading: isLoadingSeries,
    error: seriesError,
  } = useDocumentSeriesDetail(seriesId);

  const {
    data: expedients = [],
    isLoading: isLoadingExpedients,
    error: expedientsError,
  } = useSeriesExpedients(seriesId);

  const [localSearch, setLocalSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [isNewExpedientOpen, setIsNewExpedientOpen] = useState(false);
  const [contextualBanner, setContextualBanner] = useState<string | null>(null);

  const canCreateExpedient =
    policy.canCreateDocuments ||
    policy.canReviewDocuments ||
    policy.canSignDocuments;

  const canCloseExpedient =
    policy.canReviewDocuments || policy.canSignDocuments;

  const mappedSeries = useMemo(() => {
    if (!series) return null;
    return toDocumentSeriesItem(series);
  }, [series]);

  const filteredExpedients = useMemo(() => {
    const query = localSearch.trim().toLowerCase();
    return expedients.filter((exp) => {
      if (statusFilter !== 'ALL' && exp.status !== statusFilter) {
        return false;
      }
      if (!query) return true;
      return (
        exp.code.toLowerCase().includes(query) ||
        exp.title.toLowerCase().includes(query) ||
        (exp.description || '').toLowerCase().includes(query)
      );
    });
  }, [expedients, localSearch, statusFilter]);

  const handleCloseExpedient = async (
    expedientId: string,
    expedientCode: string
  ) => {
    try {
      await organizationService.closeExpedient(expedientId);
      await queryClient.invalidateQueries({ queryKey: organizationQueryKeys.all });
      setContextualBanner(`Expediente ${expedientCode} cerrado y archivado.`);
    } catch (err: unknown) {
      setContextualBanner(
        err instanceof ApiError
          ? err.userMessage
          : 'No se pudo cerrar el expediente.'
      );
    }
  };

  if (isLoadingSeries) {
    return (
      <div className="space-y-6">
        <div className="h-7 w-72 rounded-lg bg-slate-200/70 animate-pulse" />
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

  if (seriesError || !series || !mappedSeries) {
    const message =
      seriesError instanceof ApiError
        ? seriesError.userMessage
        : 'No se pudo cargar la información de la serie documental.';
    return (
      <div className="bg-white rounded-xl border border-rose-200 p-6 shadow-2xs flex items-start gap-3">
        <AlertCircle
          className="w-5 h-5 text-rose-600 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">
            Error al consultar la serie documental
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

  return (
    <div className="space-y-6">
      {/* Breadcrumb + Cabecera */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <nav
            aria-label="Ruta documental"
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
              to={`/departamentos/${series.departmentId}`}
              className="hover:text-blue-600 transition-colors"
            >
              {series.departmentName}
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span className="font-medium text-slate-700">
              {series.seriesCode} — {series.name}
            </span>
          </nav>

          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#131C2E] text-white font-mono text-[12px] font-bold">
              {series.seriesCode}
            </span>
            <h1 className="text-[22px] sm:text-[25px] font-bold text-slate-900 tracking-tight">
              {series.name}
            </h1>
          </div>
          <p className="mt-1.5 text-[13.5px] text-slate-600 max-w-3xl">
            {series.description}
          </p>
        </div>

        {canCreateExpedient && (
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setIsNewExpedientOpen(true)}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>+ Nuevo Expediente</span>
            </button>
          </div>
        )}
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

      {/* Tarjetas de resumen de la Serie Documental */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>Unidad Orgánica Propietaria</span>
          </div>
          <Link
            to={`/departamentos/${series.departmentId}`}
            className="mt-2 block text-[15px] font-bold text-slate-900 hover:text-blue-600 transition-colors"
          >
            {series.departmentName}
          </Link>
          <div className="text-[11.5px] text-slate-500 mt-1">
            Unidad responsable de la serie
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <FileSpreadsheet
              className="w-3.5 h-3.5 text-slate-400 shrink-0"
              aria-hidden="true"
            />
            <span>Valor Documental</span>
          </div>
          <div className="mt-2">
            <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200/80 text-blue-700 text-[12px] font-semibold">
              {mappedSeries.documentaryValueLabel}
            </span>
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1.5">
            Clasificación de conservación
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <CalendarClock
              className="w-3.5 h-3.5 text-slate-400 shrink-0"
              aria-hidden="true"
            />
            <span>Plazo de Retención</span>
          </div>
          <div className="mt-2 text-[16px] font-bold text-slate-900">
            {mappedSeries.retentionYearsLabel}
          </div>
          <div className="text-[11.5px] text-slate-500 mt-1">
            {mappedSeries.retentionDetail}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <FolderKanban
              className="w-3.5 h-3.5 text-slate-400 shrink-0"
              aria-hidden="true"
            />
            <span>Expedientes en la Serie</span>
          </div>
          <div className="mt-2 text-[16px] font-bold text-slate-900 tabular-nums">
            {expedients.length}
          </div>
          <div className="text-[11.5px] text-emerald-700 font-medium mt-1">
            {expedients.filter((e) => e.status === 'OPEN').length} en tramitación
          </div>
        </div>
      </div>

      {/* Tabla de Expedientes de la Serie */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-2">
            <FolderKanban className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            <h2 className="text-[15px] font-bold text-slate-900">
              Expedientes de la Serie ({filteredExpedients.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <label htmlFor="series-expedient-search" className="sr-only">
                Buscar expediente por código o título
              </label>
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="series-expedient-search"
                name="expedientSearch"
                type="search"
                value={localSearch}
                onChange={(e) => setLocalSearch(e.target.value)}
                placeholder="Buscar expediente por código o título..."
                className="h-9 pl-8 pr-3 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 outline-none w-60"
              />
            </div>

            <label htmlFor="series-expedient-status-filter" className="sr-only">
              Filtrar por estado de expediente
            </label>
            <select
              id="series-expedient-status-filter"
              name="expedientStatusFilter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="Filtrar por estado de expediente"
              className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] font-medium text-slate-700 outline-none cursor-pointer"
            >
              <option value="ALL">Todos los Estados</option>
              <option value="OPEN">En Tramitación</option>
              <option value="FINISHED">Archivado / Cerrado</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          {expedientsError ? (
            <div className="p-6 text-[13px] text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {expedientsError instanceof ApiError
                  ? expedientsError.userMessage
                  : 'No se pudieron consultar los expedientes de esta serie.'}
              </span>
            </div>
          ) : (
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5 whitespace-nowrap">Código</th>
                  <th className="py-3.5 px-4">Título y Descripción</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Nivel de Acceso</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Documentos</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Conservación</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {isLoadingExpedients ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-5 text-center text-slate-500">
                      Cargando expedientes de la serie...
                    </td>
                  </tr>
                ) : filteredExpedients.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-5 text-center text-slate-500">
                      {expedients.length === 0 ? (
                        'No hay expedientes registrados en esta serie documental.'
                      ) : (
                        <div className="flex flex-col items-center gap-2">
                          <span>
                            No se encontraron expedientes que coincidan con los filtros
                            aplicados.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setLocalSearch('');
                              setStatusFilter('ALL');
                            }}
                            className="text-[12px] font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer"
                          >
                            Limpiar filtros
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredExpedients.map((exp) => {
                    const confMeta = CONFIDENTIALITY_META[exp.confidentialityLevel];
                    const isClosed = exp.status === 'FINISHED';

                    return (
                      <tr
                        key={exp.expedientId}
                        onClick={() => navigate(`/expedientes/${exp.expedientId}`)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-4 px-5 whitespace-nowrap">
                          <span className="inline-flex items-center px-2.5 py-1 rounded bg-emerald-950 text-emerald-300 font-mono text-[11px] font-bold">
                            {exp.code}
                          </span>
                        </td>

                        <td className="py-4 px-4 max-w-[320px]">
                          <div className="font-semibold text-slate-900">{exp.title}</div>
                          <div className="text-[11.5px] text-slate-500 line-clamp-1 mt-0.5">
                            {exp.description}
                          </div>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${confMeta.badgeClass}`}
                          >
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            <span>{confMeta.label}</span>
                          </span>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                              isClosed
                                ? 'bg-slate-100 border-slate-300 text-slate-700'
                                : 'bg-blue-50 border-blue-200 text-blue-700'
                            }`}
                          >
                            {isClosed ? 'Archivado / Cerrado' : 'En Tramitación'}
                          </span>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap text-slate-700 font-medium tabular-nums">
                          {exp.documentsCount ?? 0}{' '}
                          {exp.documentsCount === 1 ? 'documento' : 'documentos'}
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap text-[12px] text-slate-600">
                          {formatRetentionDateEs(exp.retentionExpiryDate)}
                        </td>

                        <td
                          className="py-4 px-5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => navigate(`/expedientes/${exp.expedientId}`)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <FolderOpen
                                className="w-3.5 h-3.5 text-blue-600"
                                aria-hidden="true"
                              />
                              <span>Abrir Expediente</span>
                            </button>

                            {!isClosed && canCloseExpedient && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCloseExpedient(exp.expedientId, exp.code)
                                }
                                title="Cerrar expediente"
                                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Cerrar</span>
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

      {isNewExpedientOpen && (
        <NewExpedientModal
          isOpen={isNewExpedientOpen}
          department={{
            departmentId: series.departmentId,
            name: series.departmentName,
          }}
          seriesList={[mappedSeries]}
          initialSeriesCode={series.seriesCode}
          onCreated={(created) => {
            setContextualBanner(
              `Expediente ${created.code} ("${created.title}") registrado en la serie ${series.seriesCode}.`
            );
            setIsNewExpedientOpen(false);
          }}
          onClose={() => setIsNewExpedientOpen(false)}
        />
      )}
    </div>
  );
};
