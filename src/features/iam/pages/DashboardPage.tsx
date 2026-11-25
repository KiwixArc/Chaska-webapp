import {
  ArrowRight,
  ArrowUpDown,
  BadgeCheck,
  Building2,
  Clock,
  FileSearch,
  FolderOpen,
  Globe,
  KeyRound,
  Lock,
  PenLine,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { apiClient } from '../../../core/api/apiClient';
import { useAuth } from '../../../core/auth/AuthProvider';
import { CONFIDENTIALITY_META } from '../../../core/auth/policyCatalog';
import { useAuthorizationPolicy } from '../../../core/auth/useAuthorizationPolicy';
import { useKillAgent } from '../../../core/hardware/KillAgentProvider';
import { useShell } from '../../../shared/components/layout/shellContextDef';
import { DocumentPreviewModal } from '../../documents/components/DocumentPreviewModal';
import { isUuid } from '../../documents/services/documentViewerService';
import { recordDocumentService } from '../../documents/services/recordDocumentService';
import type {
  AssignedDocumentItem,
  DocumentConfidentiality,
  DocumentWorkflowStatus,
} from '../../documents/types/documents.types';
import {
  resolveDocumentSignatureBadge,
  toAssignedDocumentItem,
} from '../../documents/utils/documentMappers';
import {
  mergeRecentWithLiveDocuments,
  RECENT_DOCUMENTS_UPDATED_EVENT,
  recordRecentDocument,
} from '../../documents/utils/recentDocumentsStorage';
import {
  useAllDepartments,
  useCurrentUserProfile,
  useMyDepartments,
} from '../../organization/hooks/useOrganizationQueries';

type ConfidentialityFilter = 'ALL' | DocumentConfidentiality;
type StatusFilter = 'RECENT' | 'PENDING_ACTIVE' | 'ALL' | DocumentWorkflowStatus;
type DateSortOrder = 'RECENT' | 'OLDEST';

const TABLE_SECTION_TITLES: Record<StatusFilter, string> = {
  RECENT: 'Documentos Recientes',
  PENDING_ACTIVE: 'Documentos Asignados Pendientes',
  PENDING_SIGNATURE: 'Documentos Pendientes de Firma',
  IN_REVIEW: 'Documentos en Revisión',
  DRAFT: 'Borradores',
  SIGNED: 'Documentos Firmados',
  ARCHIVED: 'Documentos Archivados',
  DEEP_ARCHIVED: 'Archivo Histórico',
  ALL: 'Todos los Documentos',
};

const CONFIDENTIALITY_BADGE: Record<
  DocumentConfidentiality,
  { label: string; className: string; icon: React.ReactNode }
> = {
  CONFIDENTIAL: {
    label: 'Confidencial',
    className: 'bg-rose-50 text-rose-700 border-rose-200',
    icon: <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />,
  },
  RESTRICTED: {
    label: 'Restringido',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
    icon: <ShieldAlert className="w-3 h-3 shrink-0" aria-hidden="true" />,
  },
  INTERNAL: {
    label: 'Interno',
    className: 'bg-blue-50 text-blue-700 border-blue-200',
    icon: <Building2 className="w-3 h-3 shrink-0" aria-hidden="true" />,
  },
  PUBLIC: {
    label: 'Público',
    className: 'bg-slate-100 text-slate-700 border-slate-200',
    icon: <Globe className="w-3 h-3 shrink-0" aria-hidden="true" />,
  },
};

interface ImmutableAuditLogRow {
  logId: number;
  eventTimestamp: string;
  actorId?: string | null;
  actorRoles?: string | null;
  outcome?: string | null;
  actionPayload?: string | null;
  resourceId?: string | null;
  eventType?: {
    code?: string;
    name?: string;
  } | null;
}

/**
 * Panel principal operativo del trabajador autenticado (`/dashboard`).
 *
 * Adapta tarjetas métricas, accesos rápidos y tabla de documentos según permisos efectivos
 * (`DOCUMENTS_SIGN`, `DOCUMENTS_REVIEW`, `DOCUMENTS_CREATE`, `AUDIT_READ`) y vista solicitada
 * (`?vista=firmar|revisar|auditoria`), consumiendo exclusivamente documentos y registros de
 * auditoría reales del backend junto al historial reciente de UUIDs persistidos.
 */
export const DashboardPage: React.FC = () => {
  const { session, hasPermission, hasRole } = useAuth();
  const policy = useAuthorizationPolicy();
  const { isCardReady, queryHardwareStatus } = useKillAgent();
  const { searchQuery, setSearchQuery, setSearchPlaceholder } = useShell();
  const [searchParams, setSearchParams] = useSearchParams();

  const {
    data: currentUser,
    refetch: refetchUser,
    isFetching: isFetchingUser,
  } = useCurrentUserProfile();
  const {
    data: myDepartments = [],
    refetch: refetchMyDepts,
    isFetching: isFetchingDepts,
  } = useMyDepartments();

  const isAdminViewer =
    hasRole('ADMINISTRATOR') && !hasPermission('DOCUMENTS_SIGN') && !hasRole('SIGNER');
  const { data: allDepartments = [] } = useAllDepartments(isAdminViewer);
  const {
    data: realDocuments,
    isLoading: isLoadingRealDocs,
    isFetching: isFetchingRealDocs,
    isError: isRealDocsError,
    refetch: refetchRealDocs,
  } = useQuery({
    queryKey: ['dashboard-documents'],
    queryFn: () => recordDocumentService.getDocuments(),
    enabled: Boolean(session),
    retry: false,
  });

  const queryParamQ = searchParams.get('q');
  const viewMode = searchParams.get('vista');
  const canInspectAudit = hasPermission('AUDIT_READ') || hasRole('AUDITOR');

  const { data: realAuditLogs = [] } = useQuery({
    queryKey: ['dashboard-audit-logs'],
    queryFn: async () => {
      const { data } = await apiClient.get<ImmutableAuditLogRow[]>('/api/v1/audit-logs', {
        params: { limit: 50 },
      });
      return data;
    },
    enabled: Boolean(session && canInspectAudit),
    retry: false,
  });

  const [confidentialityFilter, setConfidentialityFilter] =
    useState<ConfidentialityFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('RECENT');
  const [sortOrder, setSortOrder] = useState<DateSortOrder>('RECENT');
  const [showFilterBar, setShowFilterBar] = useState(false);
  const [selectedDoc, setSelectedDoc] = useState<AssignedDocumentItem | null>(null);
  const [isRefreshingHardware, setIsRefreshingHardware] = useState(false);
  const [recentRevision, setRecentRevision] = useState(0);

  useEffect(() => {
    const handleRecentUpdate = () => setRecentRevision((prev) => prev + 1);
    window.addEventListener(RECENT_DOCUMENTS_UPDATED_EVENT, handleRecentUpdate);
    window.addEventListener('storage', handleRecentUpdate);
    return () => {
      window.removeEventListener(RECENT_DOCUMENTS_UPDATED_EVENT, handleRecentUpdate);
      window.removeEventListener('storage', handleRecentUpdate);
    };
  }, []);

  useEffect(() => {
    setSearchPlaceholder('Buscar expediente o documento...');
  }, [setSearchPlaceholder]);

  useEffect(() => {
    if (queryParamQ) {
      setSearchQuery(queryParamQ);
    }
  }, [queryParamQ, setSearchQuery]);

  const canSign = hasPermission('DOCUMENTS_SIGN') || hasRole('SIGNER');
  const canReview = hasPermission('DOCUMENTS_REVIEW') || hasRole('REVIEWER');

  const userRecentKey = session?.accountId || session?.username || null;

  const liveMappedDocuments = useMemo(() => {
    if (!session || isLoadingRealDocs || !realDocuments) return [];
    return realDocuments.map(toAssignedDocumentItem);
  }, [session, isLoadingRealDocs, realDocuments]);

  const {
    recentDocs,
    allMergedDocs: assignedDocuments,
    recentAccessMap,
  } = useMemo(() => {
    void recentRevision;
    const merged = mergeRecentWithLiveDocuments(liveMappedDocuments, userRecentKey);
    return {
      recentDocs: merged.recentDocs.filter((doc) => isUuid(doc.documentId)),
      allMergedDocs: merged.allMergedDocs.filter((doc) => isUuid(doc.documentId)),
      recentAccessMap: merged.recentAccessMap,
    };
  }, [liveMappedDocuments, userRecentKey, recentRevision]);

  const kpiStats = useMemo(() => {
    const pendingSignature = assignedDocuments.filter(
      (d) =>
        d.status === 'PENDING_SIGNATURE' ||
        d.canCurrentUserSign ||
        (d.pendingSignaturesCount ?? 0) > 0
    ).length;
    const inReview = assignedDocuments.filter((d) => d.status === 'IN_REVIEW').length;
    const signed = assignedDocuments.filter((d) => d.status === 'SIGNED').length;
    const activeDeptsCount =
      allDepartments.length > 0 ? allDepartments.length : myDepartments.length;

    if (canSign || canReview) {
      return [
        {
          id: 'pending-sign',
          label: 'PENDIENTES DE FIRMA',
          value: pendingSignature,
          valueClass: 'text-amber-600',
          iconWrapClass: 'bg-amber-50 border-amber-100 text-amber-600',
          icon: <PenLine className="w-5 h-5" aria-hidden="true" />,
        },
        {
          id: 'in-review',
          label: 'EN REVISIÓN',
          value: inReview,
          valueClass: 'text-blue-600',
          iconWrapClass: 'bg-blue-50 border-blue-100 text-blue-600',
          icon: <FileSearch className="w-5 h-5" aria-hidden="true" />,
        },
        {
          id: 'signed-recent',
          label: 'FIRMADOS RECIENTEMENTE',
          value: signed,
          valueClass: 'text-emerald-600',
          iconWrapClass: 'bg-emerald-50 border-emerald-100 text-emerald-600',
          icon: <BadgeCheck className="w-5 h-5" aria-hidden="true" />,
        },
      ];
    }

    if (canInspectAudit && !hasPermission('DOCUMENTS_CREATE')) {
      return [
        {
          id: 'audit-verified',
          label: 'EVENTOS DE AUDITORÍA VERIFICADOS',
          value: realAuditLogs.length,
          valueClass: 'text-emerald-600',
          iconWrapClass: 'bg-emerald-50 border-emerald-100 text-emerald-600',
          icon: <ShieldCheck className="w-5 h-5" aria-hidden="true" />,
        },
        {
          id: 'audit-review',
          label: 'DOCUMENTOS EN REVISIÓN',
          value: inReview,
          valueClass: 'text-blue-600',
          iconWrapClass: 'bg-blue-50 border-blue-100 text-blue-600',
          icon: <FileSearch className="w-5 h-5" aria-hidden="true" />,
        },
        {
          id: 'audit-pending',
          label: 'PENDIENTES DE FIRMA',
          value: pendingSignature,
          valueClass: 'text-amber-600',
          iconWrapClass: 'bg-amber-50 border-amber-100 text-amber-600',
          icon: <PenLine className="w-5 h-5" aria-hidden="true" />,
        },
      ];
    }

    if (isAdminViewer) {
      return [
        {
          id: 'admin-depts',
          label: 'DEPARTAMENTOS ACTIVOS',
          value: activeDeptsCount,
          valueClass: 'text-blue-600',
          iconWrapClass: 'bg-blue-50 border-blue-100 text-blue-600',
          icon: <Building2 className="w-5 h-5" aria-hidden="true" />,
        },
        {
          id: 'admin-review',
          label: 'EN REVISIÓN',
          value: inReview,
          valueClass: 'text-amber-600',
          iconWrapClass: 'bg-amber-50 border-amber-100 text-amber-600',
          icon: <FileSearch className="w-5 h-5" aria-hidden="true" />,
        },
        {
          id: 'admin-signed',
          label: 'FIRMADOS RECIENTEMENTE',
          value: signed,
          valueClass: 'text-emerald-600',
          iconWrapClass: 'bg-emerald-50 border-emerald-100 text-emerald-600',
          icon: <BadgeCheck className="w-5 h-5" aria-hidden="true" />,
        },
      ];
    }

    return [
      {
        id: 'creator-pending',
        label: 'PENDIENTES DE TRÁMITE',
        value: pendingSignature,
        valueClass: 'text-amber-600',
        iconWrapClass: 'bg-amber-50 border-amber-100 text-amber-600',
        icon: <PenLine className="w-5 h-5" aria-hidden="true" />,
      },
      {
        id: 'creator-review',
        label: 'EN REVISIÓN',
        value: inReview,
        valueClass: 'text-blue-600',
        iconWrapClass: 'bg-blue-50 border-blue-100 text-blue-600',
        icon: <FileSearch className="w-5 h-5" aria-hidden="true" />,
      },
      {
        id: 'creator-signed',
        label: 'FIRMADOS RECIENTEMENTE',
        value: signed,
        valueClass: 'text-emerald-600',
        iconWrapClass: 'bg-emerald-50 border-emerald-100 text-emerald-600',
        icon: <BadgeCheck className="w-5 h-5" aria-hidden="true" />,
      },
    ];
  }, [
    assignedDocuments,
    allDepartments.length,
    myDepartments.length,
    canSign,
    canReview,
    canInspectAudit,
    isAdminViewer,
    hasPermission,
    realAuditLogs.length,
  ]);

  const filteredDocuments = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    const sourceList = statusFilter === 'RECENT' ? recentDocs : assignedDocuments;

    return sourceList
      .filter((doc) => {
        if (statusFilter === 'PENDING_ACTIVE') {
          const isPendingSignature =
            doc.status === 'PENDING_SIGNATURE' ||
            Boolean(doc.canCurrentUserSign) ||
            (doc.pendingSignaturesCount ?? 0) > 0;
          if (!isPendingSignature && doc.status !== 'IN_REVIEW') {
            return false;
          }
        } else if (
          statusFilter !== 'RECENT' &&
          statusFilter !== 'ALL' &&
          doc.status !== statusFilter
        ) {
          return false;
        }

        if (
          confidentialityFilter !== 'ALL' &&
          doc.confidentiality !== confidentialityFilter
        ) {
          return false;
        }

        if (!normalizedSearch) return true;

        return (
          doc.documentCode.toLowerCase().includes(normalizedSearch) ||
          doc.title.toLowerCase().includes(normalizedSearch) ||
          doc.expedientCode.toLowerCase().includes(normalizedSearch) ||
          doc.expedientTitle.toLowerCase().includes(normalizedSearch) ||
          doc.seriesName.toLowerCase().includes(normalizedSearch)
        );
      })
      .sort((a, b) => {
        if (statusFilter === 'RECENT' && sortOrder === 'RECENT') {
          const accessA = recentAccessMap.get(a.documentId) ?? 0;
          const accessB = recentAccessMap.get(b.documentId) ?? 0;
          if (accessA !== accessB) {
            return accessB - accessA;
          }
        }
        return sortOrder === 'RECENT'
          ? b.assignedTimestamp - a.assignedTimestamp
          : a.assignedTimestamp - b.assignedTimestamp;
      });
  }, [
    recentDocs,
    assignedDocuments,
    recentAccessMap,
    statusFilter,
    confidentialityFilter,
    searchQuery,
    sortOrder,
  ]);

  const auditRecords = useMemo(
    () =>
      canInspectAudit && viewMode === 'pki'
        ? realAuditLogs.map((row) => ({
            auditId: String(row.logId),
            eventCode: row.eventType?.code || 'AUDIT_EVENT',
            actorUsername: row.actorRoles || row.actorId || 'Sistema',
            summary: row.actionPayload || row.eventType?.name || 'Evento registrado',
            timestampLabel: row.eventTimestamp
              ? new Date(row.eventTimestamp).toLocaleString('es-PE')
              : '—',
            outcome: row.outcome || 'SUCCESS',
          }))
        : [],
    [canInspectAudit, viewMode, realAuditLogs]
  );

  if (!session) return null;

  const displayName = currentUser?.fullName || session.fullName;
  const isRefreshing =
    isFetchingUser || isFetchingDepts || isFetchingRealDocs || isRefreshingHardware;
  const pendingPriorityCount = assignedDocuments.filter(
    (d) =>
      d.status === 'PENDING_SIGNATURE' ||
      d.canCurrentUserSign ||
      (d.pendingSignaturesCount ?? 0) > 0
  ).length;

  const activeSelectedDoc = selectedDoc
    ? (assignedDocuments.find((d) => d.documentId === selectedDoc.documentId) ?? selectedDoc)
    : null;

  const handleRefreshInbox = async () => {
    setIsRefreshingHardware(true);
    try {
      await Promise.all([
        refetchUser(),
        refetchMyDepts(),
        refetchRealDocs(),
        queryHardwareStatus(),
      ]);
    } finally {
      setIsRefreshingHardware(false);
    }
  };

  const handleClearFilters = () => {
    setConfidentialityFilter('ALL');
    setStatusFilter('RECENT');
    setSearchQuery('');
    if (queryParamQ) {
      const next = new URLSearchParams(searchParams);
      next.delete('q');
      setSearchParams(next, { replace: true });
    }
  };

  const hasActiveFilters =
    confidentialityFilter !== 'ALL' ||
    statusFilter !== 'RECENT' ||
    Boolean(searchQuery.trim());

  const maxLevelMeta = CONFIDENTIALITY_META[policy.maxConfidentialityLevel];

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[22px] sm:text-[24px] font-bold text-slate-900 tracking-tight">
              Panel de Control Documental
            </h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10.5px] font-bold uppercase tracking-wider">
              {policy.businessProfileName}
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10.5px] font-bold uppercase tracking-wider ${maxLevelMeta.badgeClass}`}
            >
              <span>Nivel: {maxLevelMeta.label}</span>
            </span>
          </div>
          <p className="text-[13.5px] text-slate-500 mt-1">Bienvenido, {displayName}</p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => void handleRefreshInbox()}
            disabled={isRefreshing}
            className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 active:bg-slate-100 disabled:opacity-60 text-[13px] font-medium text-slate-700 inline-flex items-center gap-2 shadow-2xs transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 text-slate-500 ${isRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Actualizar Bandeja</span>
          </button>

          <button
            type="button"
            onClick={() => setShowFilterBar((prev) => !prev)}
            className={`px-3.5 py-2 rounded-lg border text-[13px] font-medium inline-flex items-center gap-2 shadow-2xs transition-colors cursor-pointer ${
              showFilterBar || hasActiveFilters
                ? 'bg-blue-50 border-blue-200 text-blue-700'
                : 'bg-white border-slate-200 hover:bg-slate-50 text-slate-700'
            }`}
          >
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
            <span>Filtros</span>
          </button>
        </div>
      </div>

      {/* Grid de 3 Tarjetas KPI dinámicas por rol */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {kpiStats.map((card) => (
          <div
            key={card.id}
            className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-2xs flex items-start justify-between gap-4"
          >
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                {card.label}
              </div>
              <div
                className={`text-[32px] font-bold leading-none mt-2.5 tabular-nums ${card.valueClass}`}
              >
                {card.value}
              </div>
            </div>
            <div
              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${card.iconWrapClass}`}
            >
              {card.icon}
            </div>
          </div>
        ))}
      </div>

      {/* Acceso rápido visible a Mis Departamentos */}
      <div className="bg-white rounded-xl border border-slate-200/80 px-5 py-3.5 shadow-2xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-slate-700">
            <Building2 className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <span>Mis Departamentos:</span>
          </span>

          {myDepartments.length > 0 ? (
            myDepartments.map((dept) => (
              <Link
                key={dept.departmentId}
                to={`/departamentos/${dept.departmentId}`}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200/80 hover:border-blue-200 text-[12px] font-medium text-slate-700 transition-colors"
              >
                <span>{dept.name}</span>
              </Link>
            ))
          ) : (
            <Link
              to="/departamentos"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 hover:bg-blue-50 hover:text-blue-700 border border-slate-200/80 text-[12px] font-medium text-slate-700 transition-colors"
            >
              <span>Ver departamento asignado</span>
            </Link>
          )}
        </div>

        <Link
          to="/departamentos"
          className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-blue-600 hover:text-blue-700 shrink-0"
        >
          <span>Ir a Departamentos</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Link>
      </div>

      {/* Vista condicional de Registro de Auditoría */}
      {canInspectAudit && viewMode === 'pki' && (
        <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" aria-hidden="true" />
              <h2 className="text-[15px] font-bold text-slate-900">
                Registro Institucional de Auditoría
              </h2>
            </div>
            <Link
              to="/dashboard"
              className="text-[12px] font-semibold text-blue-600 hover:text-blue-700"
            >
              Volver a Bandeja
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-5">Evento</th>
                  <th className="py-3 px-4">Usuario</th>
                  <th className="py-3 px-4">Detalle</th>
                  <th className="py-3 px-4">Fecha</th>
                  <th className="py-3 px-5 text-right">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {auditRecords.map((item) => (
                  <tr key={item.auditId} className="hover:bg-slate-50/60">
                    <td className="py-3 px-5 font-mono text-[12px] font-semibold text-slate-800">
                      {item.eventCode}
                    </td>
                    <td className="py-3 px-4 text-slate-700">{item.actorUsername}</td>
                    <td className="py-3 px-4 text-slate-600">{item.summary}</td>
                    <td className="py-3 px-4 text-slate-500">{item.timestampLabel}</td>
                    <td className="py-3 px-5 text-right">
                      <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                        Verificado
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tarjeta de Tabla: Documentos Recientes y Bandeja Documental */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        {/* Barra superior de la tabla */}
        <div className="px-5 py-4 border-b border-slate-200/80 flex flex-col gap-3">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-[15.5px] font-bold text-slate-900">
                {TABLE_SECTION_TITLES[statusFilter]}
              </h2>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                {pendingPriorityCount} pendientes prioritarios
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Filtro de nivel de acceso */}
              <label
                htmlFor="dashboard-confidentiality-filter"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 text-[12.5px] text-slate-700"
              >
                <span className="text-slate-500 font-medium">Nivel de Acceso:</span>
                <select
                  id="dashboard-confidentiality-filter"
                  name="confidentialityFilter"
                  value={confidentialityFilter}
                  onChange={(e) =>
                    setConfidentialityFilter(e.target.value as ConfidentialityFilter)
                  }
                  aria-label="Filtrar por nivel de acceso"
                  className="bg-transparent font-semibold text-slate-800 outline-none cursor-pointer"
                >
                  <option value="ALL">Todos</option>
                  <option value="CONFIDENTIAL">Confidencial</option>
                  <option value="RESTRICTED">Restringido</option>
                  <option value="INTERNAL">Interno</option>
                  <option value="PUBLIC">Público</option>
                </select>
              </label>

              {/* Orden por fecha */}
              <button
                type="button"
                onClick={() =>
                  setSortOrder((prev) => (prev === 'RECENT' ? 'OLDEST' : 'RECENT'))
                }
                className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50/60 hover:bg-slate-100 text-[12.5px] font-medium text-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <ArrowUpDown className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                <span>Orden: {sortOrder === 'RECENT' ? 'Recientes' : 'Antiguos'}</span>
              </button>
            </div>
          </div>

          {/* Pestañas rápidas de vista */}
          <div className="flex flex-wrap items-center gap-1.5 text-[12px]">
            {(
              [
                { id: 'RECENT', label: 'Recientes' },
                { id: 'PENDING_ACTIVE', label: 'Pendientes Activos' },
                { id: 'SIGNED', label: 'Firmados' },
                { id: 'DRAFT', label: 'Borradores' },
                { id: 'ALL', label: 'Todos' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setStatusFilter(tab.id)}
                className={`px-3 py-1 rounded-full font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                  statusFilter === tab.id
                    ? 'bg-slate-900 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                }`}
              >
                {tab.id === 'RECENT' && (
                  <Clock className="w-3 h-3" aria-hidden="true" />
                )}
                <span>{tab.label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Fila expandible de filtros adicionales */}
        {showFilterBar && (
          <div className="px-5 py-3 bg-slate-50/70 border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="font-semibold text-slate-500 mr-1">Estado:</span>
              {(
                [
                  { id: 'PENDING_SIGNATURE', label: 'Solo Firma' },
                  { id: 'IN_REVIEW', label: 'En Revisión' },
                  { id: 'ARCHIVED', label: 'Archivados' },
                ] as const
              ).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setStatusFilter(option.id)}
                  className={`px-3 py-1 rounded-full font-medium transition-colors cursor-pointer ${
                    statusFilter === option.id
                      ? 'bg-blue-600 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-[12px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        )}

        {/* Tabla */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-5 whitespace-nowrap">Código Documento</th>
                <th className="py-3.5 px-4">Título</th>
                <th className="py-3.5 px-4">Expediente</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Nivel de Acceso</th>
                <th className="py-3.5 px-4 whitespace-nowrap">Fecha de Asignación</th>
                <th className="py-3.5 px-5 text-right whitespace-nowrap">Acción</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-slate-100 text-[13px]">
              {isLoadingRealDocs ? (
                <tr>
                  <td colSpan={6} className="py-10 px-5 text-center text-slate-500">
                    Cargando documentos asignados...
                  </td>
                </tr>
              ) : isRealDocsError ? (
                <tr>
                  <td colSpan={6} className="py-10 px-5 text-center text-rose-700">
                    <div className="flex flex-col items-center gap-2.5">
                      <span>
                        No se pudo consultar la bandeja documental en el servidor.
                      </span>
                      <button
                        type="button"
                        onClick={() => void refetchRealDocs()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12px] font-semibold cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Reintentar</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : filteredDocuments.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-5 text-center text-slate-500">
                    {assignedDocuments.length === 0 && !hasActiveFilters ? (
                      <div className="flex flex-col items-center gap-2.5">
                        <span>
                          Aún no tienes documentos registrados o asignados en tu bandeja.
                        </span>
                        <Link
                          to="/departamentos"
                          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold transition-colors"
                        >
                          <span>Ir a Mis Departamentos</span>
                          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    ) : (
                      <div className="flex flex-col items-center gap-2">
                        <span>
                          No se encontraron documentos que coincidan con los criterios
                          aplicados.
                        </span>
                        <div className="flex flex-wrap items-center justify-center gap-3">
                          {statusFilter !== 'ALL' && assignedDocuments.length > 0 && (
                            <button
                              type="button"
                              onClick={() => setStatusFilter('ALL')}
                              className="text-[12px] font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer"
                            >
                              Ver todos los documentos
                            </button>
                          )}
                          {hasActiveFilters && (
                            <button
                              type="button"
                              onClick={handleClearFilters}
                              className="text-[12px] font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer"
                            >
                              Limpiar filtros
                            </button>
                          )}
                          {assignedDocuments.length === 0 && (
                            <Link
                              to="/departamentos"
                              className="text-[12px] font-semibold text-blue-600 hover:text-blue-700 underline"
                            >
                              Ir a Mis Departamentos
                            </Link>
                          )}
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              ) : (
                filteredDocuments.map((doc) => {
                  const badge = CONFIDENTIALITY_BADGE[doc.confidentiality];
                  const caps = policy.getDocumentCapabilities({
                    confidentiality: doc.confidentiality,
                    status: doc.status,
                    requiresDnieSignature: doc.requiresDnieSignature,
                  });
                  const sigBadge = resolveDocumentSignatureBadge({
                    lifecycleState: doc.status,
                    requiresSignature: doc.requiresSignature,
                    pendingSignaturesCount: doc.pendingSignaturesCount,
                    completedSignaturesCount: doc.completedSignaturesCount,
                    canCurrentUserSign: doc.canCurrentUserSign,
                    signersSummary: doc.signersSummary,
                  });
                  const showSigInfo =
                    isUuid(doc.documentId) ||
                    doc.requiresSignature !== undefined ||
                    Boolean(doc.signersSummary);

                  return (
                    <tr
                      key={doc.documentId}
                      className={`transition-colors ${
                        caps.canView
                          ? 'hover:bg-slate-50/70'
                          : 'bg-slate-50/60 opacity-85'
                      }`}
                    >
                      <td className="py-3.5 px-5 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 border border-slate-200/80 font-mono text-[11.5px] font-semibold text-slate-700">
                            {doc.documentCode}
                          </span>
                          {doc.currentVersionNumber && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-indigo-50 border border-indigo-200 text-indigo-700 font-mono text-[10.5px] font-bold">
                              v{doc.currentVersionNumber}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-medium text-slate-900 max-w-[300px]">
                        <div className="flex flex-col gap-1">
                          <span className="line-clamp-1" title={doc.title}>
                            {doc.title}
                          </span>
                          {showSigInfo && sigBadge.tone !== 'none' && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[10.5px] font-semibold ${sigBadge.badgeClass}`}
                              >
                                {sigBadge.label}
                              </span>
                              {sigBadge.signersSummary && (
                                <span
                                  className="text-[11px] font-normal text-slate-500 truncate max-w-[200px]"
                                  title={sigBadge.signersSummary}
                                >
                                  {sigBadge.signersSummary}
                                </span>
                              )}
                            </div>
                          )}
                          {!caps.canView && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700">
                              <ShieldAlert
                                className="w-3 h-3 shrink-0"
                                aria-hidden="true"
                              />
                              <span>
                                Nivel requerido superior al de su cargo (Máx.{' '}
                                {maxLevelMeta.label})
                              </span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5 text-slate-700">
                          <FolderOpen
                            className="w-3.5 h-3.5 text-blue-600 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="font-semibold text-blue-600">
                            {doc.expedientCode}:
                          </span>
                          <span className="text-slate-600 truncate max-w-[180px]">
                            {doc.expedientTitle}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11.5px] font-semibold ${badge.className}`}
                          >
                            {badge.icon}
                            <span>{badge.label}</span>
                          </span>
                          {caps.canView && caps.requiresPinReauth && (
                            <span
                              title="Esta acción solicita confirmar el PIN del DNIe"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold"
                            >
                              <KeyRound className="w-2.5 h-2.5" aria-hidden="true" />
                              <span>Requiere PIN</span>
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-600">
                        {doc.assignedAtLabel}
                      </td>

                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            recordRecentDocument(doc, userRecentKey);
                            setSelectedDoc(doc);
                          }}
                          className={`px-3.5 py-1.5 rounded-lg text-[12px] font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer ${
                            !caps.canView
                              ? 'bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700'
                              : doc.canCurrentUserSign || caps.canSign
                                ? 'bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white'
                                : 'bg-slate-900 hover:bg-slate-800 text-white'
                          }`}
                        >
                          {!caps.canView ? (
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                          ) : (
                            <PenLine className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          <span>
                            {caps.canView && doc.canCurrentUserSign
                              ? 'Firmar / Abrir'
                              : caps.primaryActionLabel}
                          </span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Pie mínimo de tabla */}
        <div className="px-5 py-3 border-t border-slate-100 bg-slate-50/40 flex items-center justify-between text-[12px] text-slate-500">
          <span>
            {filteredDocuments.length}{' '}
            {filteredDocuments.length === 1 ? 'registro listado' : 'registros listados'}
          </span>
          {hasActiveFilters && (
            <button
              type="button"
              onClick={handleClearFilters}
              className="text-blue-600 hover:text-blue-700 font-medium cursor-pointer"
            >
              Restablecer vista
            </button>
          )}
        </div>
      </div>

      {/* Modal de vista previa documental */}
      <DocumentPreviewModal
        document={activeSelectedDoc}
        versionId={activeSelectedDoc?.versionId}
        canSign={canSign}
        isCardReady={isCardReady}
        onClose={() => setSelectedDoc(null)}
      />
    </div>
  );
};
