import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Archive,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronRight,
  Download,
  FilePlus2,
  FolderClosed,
  FolderKanban,
  FolderOpen,
  KeyRound,
  Layers,
  Lock,
  Plus,
  Search,
  ShieldCheck,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { ApiError } from '../../../core/api/apiError';
import { useAuth } from '../../../core/auth/AuthProvider';
import { CONFIDENTIALITY_META } from '../../../core/auth/policyCatalog';
import { useAuthorizationPolicy } from '../../../core/auth/useAuthorizationPolicy';
import { useShell } from '../../../shared/components/layout/shellContextDef';
import {
  getUserInitials,
  resolvePrimaryDepartmentId,
} from '../../../shared/utils/userDisplay';
import type { DocumentaryValue } from '../../documents/types/documents.types';
import { ManageCollaboratorModal } from '../components/ManageCollaboratorModal';
import { NewExpedientModal } from '../components/NewExpedientModal';
import {
  organizationQueryKeys,
  useCurrentUserProfile,
  useDepartmentCollaborators,
  useDepartmentDetail,
  useDepartmentDocumentSeries,
  useDepartmentExpedients,
  useMyDepartments,
} from '../hooks/useOrganizationQueries';
import { organizationService } from '../services/organizationService';
import type { UserResource } from '../types/organization.types';
import { toDocumentSeriesItem } from '../utils/documentSeriesMapper';

type ActiveTab = 'SERIES' | 'EXPEDIENTS' | 'COLLABORATORS';
type SeriesValueFilter = 'ALL' | DocumentaryValue;
type CollaboratorStatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

function resolveInitialTab(tabParam: string | null): ActiveTab {
  if (!tabParam) return 'SERIES';
  const normalized = tabParam.toLowerCase();
  if (normalized === 'expedients' || normalized === 'expedientes') return 'EXPEDIENTS';
  if (
    normalized === 'collaborators' ||
    normalized === 'personal' ||
    normalized === 'trabajadores'
  ) {
    return 'COLLABORATORS';
  }
  return 'SERIES';
}

/**
 * Vista integral de un departamento institucional (`/departamentos` y `/departamentos/:departmentId`).
 *
 * Valida el alcance departamental del usuario (`policy.canAccessDepartment`), redirigiendo a su
 * departamento principal si carece de acceso. Organiza en pestañas (`?tab=series|expedientes|personal`):
 * - Series documentales reales o de respaldo con filtro por valor documental.
 * - Expedientes del departamento con creación (`NewExpedientModal`) y cierre.
 * - Directorio de colaboradores asignados con edición (`ManageCollaboratorModal`) y enlace de alta.
 */
export const DepartmentViewPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const policy = useAuthorizationPolicy();
  const { searchQuery, setSearchPlaceholder } = useShell();
  const params = useParams<{ departmentId?: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const { data: currentUser } = useCurrentUserProfile();
  const { data: myDepartments = [], isLoading: isLoadingMyDepts } = useMyDepartments();

  const parsedParamId = params.departmentId ? Number(params.departmentId) : null;
  const primaryDepartmentId = resolvePrimaryDepartmentId(
    currentUser,
    myDepartments,
    session
  );

  const canAccessParsedDept =
    parsedParamId !== null &&
    Number.isInteger(parsedParamId) &&
    parsedParamId > 0 &&
    (policy.canAccessDepartment(parsedParamId) ||
      myDepartments.some(
        (d) =>
          d.departmentId === parsedParamId ||
          d.subDepartments?.some((s) => s.departmentId === parsedParamId)
      ));

  const resolvedDepartmentId = canAccessParsedDept
    ? parsedParamId
    : primaryDepartmentId;

  const {
    data: department,
    isLoading: isLoadingDetail,
    error: detailError,
  } = useDepartmentDetail(resolvedDepartmentId);

  const {
    data: collaborators = [],
    isLoading: isLoadingCollaborators,
    error: collaboratorsError,
  } = useDepartmentCollaborators(resolvedDepartmentId);

  const { data: backendSeries = [], isLoading: isLoadingSeries } =
    useDepartmentDocumentSeries(resolvedDepartmentId, true);
  const { data: backendExpedients = [], isLoading: isLoadingExpedients } =
    useDepartmentExpedients(resolvedDepartmentId, true);

  const tabQueryParam = searchParams.get('tab');
  const serieQueryParam = searchParams.get('serie');

  const [manualTab, setManualTab] = useState<ActiveTab>('SERIES');
  const activeTab: ActiveTab = tabQueryParam
    ? resolveInitialTab(tabQueryParam)
    : manualTab;
  const [seriesLocalSearch, setSeriesLocalSearch] = useState('');
  const [seriesValueFilter, setSeriesValueFilter] = useState<SeriesValueFilter>('ALL');
  const [collabLocalSearch, setCollabLocalSearch] = useState('');
  const [collabStatusFilter, setCollabStatusFilter] =
    useState<CollaboratorStatusFilter>('ALL');
  const [isNewExpedientOpen, setIsNewExpedientOpen] = useState(false);
  const [preselectedSeriesId, setPreselectedSeriesId] = useState<string | null>(null);
  const [managedCollaborator, setManagedCollaborator] = useState<UserResource | null>(
    null
  );
  const [contextualBanner, setContextualBanner] = useState<string | null>(null);

  const activeManagedCollaborator = useMemo(() => {
    if (!managedCollaborator) return null;
    return (
      collaborators.find((u) => u.userId === managedCollaborator.userId) ??
      managedCollaborator
    );
  }, [collaborators, managedCollaborator]);

  useEffect(() => {
    setSearchPlaceholder('Buscar serie documental, expediente o trabajador...');
  }, [setSearchPlaceholder]);

  const canCreateExpedient =
    policy.canCreateDocuments ||
    policy.canReviewDocuments ||
    policy.canSignDocuments;

  const canCloseExpedient =
    policy.canReviewDocuments || policy.canSignDocuments;

  const departmentSeries = useMemo(() => {
    if (!department) return [];
    return backendSeries.map((s) => toDocumentSeriesItem(s, department.name));
  }, [department, backendSeries]);

  const departmentExpedients = useMemo(() => {
    if (!department) return [];
    return backendExpedients.map((exp) => ({
      expedientId: exp.expedientId,
      expedientCode: exp.code,
      title: exp.title,
      description: exp.description,
      departmentId: exp.departmentId,
      departmentName: exp.departmentName || department.name,
      seriesCode: exp.seriesCode,
      seriesName: exp.seriesName,
      documentsCount: exp.documentsCount ?? 0,
      confidentiality: exp.confidentialityLevel || 'INTERNAL',
      status: exp.status === 'FINISHED' ? ('CLOSED' as const) : ('ACTIVE' as const),
    }));
  }, [department, backendExpedients]);

  const filteredSeries = useMemo(() => {
    const query = (seriesLocalSearch || searchQuery || serieQueryParam || '')
      .trim()
      .toLowerCase();

    return departmentSeries.filter((item) => {
      if (seriesValueFilter !== 'ALL' && item.documentaryValue !== seriesValueFilter) {
        return false;
      }
      if (!query) return true;
      return (
        item.seriesCode.toLowerCase().includes(query) ||
        item.name.toLowerCase().includes(query) ||
        item.description.toLowerCase().includes(query) ||
        item.departmentName.toLowerCase().includes(query) ||
        item.documentaryValueLabel.toLowerCase().includes(query)
      );
    });
  }, [
    departmentSeries,
    seriesLocalSearch,
    searchQuery,
    serieQueryParam,
    seriesValueFilter,
  ]);

  const filteredCollaborators = useMemo(() => {
    const query = (collabLocalSearch || searchQuery).trim().toLowerCase();

    return collaborators.filter((user) => {
      if (collabStatusFilter === 'ACTIVE' && !user.isActive) return false;
      if (collabStatusFilter === 'INACTIVE' && user.isActive) return false;
      if (!query) return true;

      return (
        user.fullName.toLowerCase().includes(query) ||
        user.username.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query) ||
        user.documentNumber.toLowerCase().includes(query) ||
        (user.businessProfileName || '').toLowerCase().includes(query)
      );
    });
  }, [collaborators, collabLocalSearch, searchQuery, collabStatusFilter]);

  const totalAssociatedExpedients = useMemo(() => {
    return backendExpedients.filter((e) => e.status === 'OPEN').length;
  }, [backendExpedients]);

  const activeCollaboratorsCount = useMemo(
    () => collaborators.filter((c) => c.isActive).length,
    [collaborators]
  );

  if (!session) return null;

  if (
    parsedParamId !== null &&
    !isLoadingMyDepts &&
    !canAccessParsedDept &&
    primaryDepartmentId
  ) {
    return <Navigate to={`/departamentos/${primaryDepartmentId}`} replace />;
  }

  const isPrimaryInDepartment = (user: UserResource, targetDeptId: number): boolean => {
    const match = user.departments?.find((d) => d.departmentId === targetDeptId);
    if (match) return match.isPrimary;
    return user.departmentId === targetDeptId;
  };

  const handleTabSwitch = (nextTab: ActiveTab) => {
    setManualTab(nextTab);
    const nextParams = new URLSearchParams(searchParams);
    if (nextTab === 'SERIES') nextParams.set('tab', 'series');
    else if (nextTab === 'EXPEDIENTS') nextParams.set('tab', 'expedients');
    else nextParams.set('tab', 'collaborators');
    setSearchParams(nextParams, { replace: true });
  };

  const handleCloseExpedient = async (expedientId: string, expedientCode: string) => {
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

  const handleExportJson = () => {
    if (!department) return;
    const payload = {
      exportedAt: new Date().toISOString(),
      exportedBy: currentUser?.username || session.username,
      organization: currentUser?.organizationName || 'Chasca Institutional NGO',
      department: {
        ...department,
        code: `DEP-${String(department.departmentId).padStart(2, '0')}`,
      },
      workersCount: collaborators.length,
      workers: collaborators,
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `ficha-departamento-${department.departmentId}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
  };

  const clearSerieParam = () => {
    if (serieQueryParam) {
      const next = new URLSearchParams(searchParams);
      next.delete('serie');
      setSearchParams(next, { replace: true });
    }
    setSeriesLocalSearch('');
  };

  if (isLoadingMyDepts || isLoadingDetail) {
    return (
      <div className="space-y-6">
        <div className="h-8 w-64 rounded-lg bg-slate-200/70 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
          {Array.from({ length: 5 }).map((_, idx) => (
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

  if (detailError) {
    const errorMessage =
      detailError instanceof ApiError
        ? detailError.userMessage
        : 'No se pudo cargar la información del departamento.';

    return (
      <div className="bg-white rounded-xl border border-rose-200 p-6 shadow-2xs flex items-start gap-3">
        <AlertCircle
          className="w-5 h-5 text-rose-600 shrink-0 mt-0.5"
          aria-hidden="true"
        />
        <div>
          <h2 className="text-[15px] font-bold text-slate-900">
            Error al consultar el departamento
          </h2>
          <p className="text-[13px] text-rose-700 mt-1">{errorMessage}</p>
          <button
            type="button"
            onClick={() => navigate('/dashboard')}
            className="mt-4 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-[12.5px] font-semibold cursor-pointer"
          >
            Volver a Bandeja Principal
          </button>
        </div>
      </div>
    );
  }

  if (!department) {
    return (
      <div className="bg-white rounded-xl border border-slate-200/80 p-8 text-center">
        <Building2 className="w-8 h-8 text-slate-400 mx-auto mb-2" aria-hidden="true" />
        <p className="text-[14px] font-semibold text-slate-800">
          No se encontró ningún departamento asignado.
        </p>
      </div>
    );
  }

  const departmentCode = `DEP-${String(department.departmentId).padStart(2, '0')}`;
  const isUserMultiDept = myDepartments.length > 1;
  const visibleAvatarCollaborators = collaborators.slice(0, 4);
  const extraCollaboratorsCount = Math.max(
    0,
    collaborators.length - visibleAvatarCollaborators.length
  );
  const maxAbacMeta = CONFIDENTIALITY_META[policy.maxConfidentialityLevel];
  const canNavigateToParentDept =
    Boolean(department.parentDepartmentId) &&
    policy.canAccessDepartment(department.parentDepartmentId as number);

  return (
    <div className="space-y-6">
      {/* Selector rápido de departamentos cuando el usuario pertenece a varios */}
      {isUserMultiDept && (
        <div className="bg-white rounded-xl border border-slate-200/80 px-4 py-2.5 shadow-2xs flex flex-wrap items-center gap-2">
          <span className="text-[11.5px] font-bold uppercase tracking-wider text-slate-400 mr-1">
            Mis Departamentos:
          </span>
          {myDepartments.map((dept) => {
            const isCurrent = dept.departmentId === department.departmentId;
            return (
              <Link
                key={dept.departmentId}
                to={`/departamentos/${dept.departmentId}`}
                className={`px-3 py-1 rounded-full text-[12px] font-semibold transition-colors ${
                  isCurrent
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70'
                }`}
              >
                {dept.name}
              </Link>
            );
          })}
        </div>
      )}

      {/* Breadcrumb + Título + Acciones */}
      <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-4">
        <div>
          <nav
            aria-label="Ruta departamental"
            className="flex items-center gap-1.5 text-[12.5px] text-slate-500 mb-1.5"
          >
            <Link
              to="/departamentos"
              className="inline-flex items-center gap-1.5 hover:text-blue-600 transition-colors"
            >
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Departamentos</span>
            </Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span className="font-medium text-slate-700">{department.name}</span>
          </nav>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-[24px] sm:text-[26px] font-bold text-slate-900 tracking-tight">
              {department.name}
            </h1>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10.5px] font-bold uppercase tracking-wider">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-600" aria-hidden="true" />
              <span>{departmentCode}</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleExportJson}
            className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 active:bg-slate-100 text-[13px] font-medium text-slate-700 inline-flex items-center gap-2 shadow-2xs transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4 text-slate-500" aria-hidden="true" />
            <span>Exportar Ficha</span>
          </button>

          {policy.canCreateAccounts && (
            <button
              type="button"
              onClick={() =>
                navigate(`/personal/nuevo?departmentId=${department.departmentId}`)
              }
              className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-2xs transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>+ Nuevo Trabajador</span>
            </button>
          )}

          {canCreateExpedient && departmentSeries.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setPreselectedSeriesId(null);
                setIsNewExpedientOpen(true);
              }}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>+ Nuevo Expediente</span>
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

      {/* Grid de 5 tarjetas métricas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3.5">
        {/* 1. Dependencia Jerárquica */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <Layers className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>Dependencia Jerárquica</span>
          </div>
          <div className="mt-2.5">
            {department.parentDepartmentId ? (
              canNavigateToParentDept ? (
                <Link
                  to={`/departamentos/${department.parentDepartmentId}`}
                  className="text-[15px] font-bold text-slate-900 hover:text-blue-600 transition-colors line-clamp-2"
                >
                  {department.parentDepartmentName || 'Unidad Superior'}
                </Link>
              ) : (
                <div className="text-[15px] font-bold text-slate-900 line-clamp-2">
                  {department.parentDepartmentName || 'Unidad Superior'}
                </div>
              )
            ) : (
              <div className="text-[15px] font-bold text-slate-900">
                Dirección General (Raíz)
              </div>
            )}
            <div className="text-[11.5px] text-slate-500 mt-1">
              {department.parentDepartmentId
                ? 'Unidad orgánica dependiente'
                : 'Órgano raíz institucional'}
            </div>
          </div>
        </div>

        {/* 2. Organización / Área */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>Organización / Área</span>
          </div>
          <div className="mt-2.5">
            <div className="text-[15px] font-bold text-slate-900 line-clamp-2">
              {currentUser?.organizationName || 'Chasca Institutional NGO'}
            </div>
            <div className="text-[11.5px] text-slate-500 mt-1">Entidad institucional</div>
          </div>
        </div>

        {/* 3. Personal Asignado */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>Personal Asignado</span>
          </div>
          <div className="mt-2.5">
            <div className="text-[16px] font-bold text-slate-900 tabular-nums">
              {isLoadingCollaborators
                ? 'Cargando...'
                : `${collaborators.length} ${
                    collaborators.length === 1 ? 'Trabajador' : 'Trabajadores'
                  }`}
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex -space-x-2">
                {visibleAvatarCollaborators.map((collab) => (
                  <span
                    key={collab.userId}
                    title={collab.fullName}
                    className="w-7 h-7 rounded-full bg-blue-100 border-2 border-white text-blue-700 text-[10px] font-bold flex items-center justify-center"
                  >
                    {getUserInitials(collab.fullName, collab.firstNames, collab.lastNames)}
                  </span>
                ))}
                {extraCollaboratorsCount > 0 && (
                  <span className="w-7 h-7 rounded-full bg-slate-100 border-2 border-white text-slate-700 text-[10px] font-bold flex items-center justify-center">
                    +{extraCollaboratorsCount}
                  </span>
                )}
              </div>
              <span className="px-2 py-0.5 rounded bg-cyan-50 border border-cyan-200/80 text-cyan-800 text-[10.5px] font-semibold">
                {activeCollaboratorsCount} activos
              </span>
            </div>
          </div>
        </div>

        {/* 4. Expedientes Activos */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <FolderOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>Expedientes Activos</span>
          </div>
          <div className="mt-2.5">
            <div className="text-[16px] font-bold text-slate-900 tabular-nums">
              {totalAssociatedExpedients} En Tramitación
            </div>
            <div className="text-[11.5px] text-emerald-700 font-medium mt-1">
              {departmentSeries.length} series documentales
            </div>
          </div>
        </div>

        {/* 5. Cargo y Nivel de Acceso */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            <span>Cargo y Nivel de Acceso</span>
          </div>
          <div className="mt-2.5">
            <div
              className="text-[14px] font-bold text-slate-900 line-clamp-1"
              title={policy.businessProfileName}
            >
              {policy.businessProfileName}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded border text-[10.5px] font-bold ${maxAbacMeta.badgeClass}`}
              >
                Nivel: {maxAbacMeta.label}
              </span>
              {policy.requiresPinStepUp && (
                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9.5px] font-bold">
                  <KeyRound className="w-2.5 h-2.5" aria-hidden="true" />
                  <span>Requiere PIN</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-departamentos y Unidades Funcionales */}
      <section aria-labelledby="subdepartments-heading" className="space-y-3">
        <div className="flex items-center gap-2.5">
          <h2
            id="subdepartments-heading"
            className="text-[15.5px] font-bold text-slate-900"
          >
            Sub-departamentos y Unidades Funcionales
          </h2>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-semibold">
            {department.subDepartments.length}{' '}
            {department.subDepartments.length === 1 ? 'Unidad' : 'Unidades'}
          </span>
        </div>

        {department.subDepartments.length === 0 ? (
          <div className="bg-white rounded-xl border border-slate-200/80 px-5 py-4 text-[13px] text-slate-500 shadow-2xs">
            Esta unidad no cuenta con sub-departamentos dependientes.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {department.subDepartments.map((sub) => (
              <Link
                key={sub.departmentId}
                to={`/departamentos/${sub.departmentId}`}
                className="group bg-white rounded-xl border border-slate-200/80 hover:border-blue-300 p-4 shadow-2xs hover:shadow-sm transition-all flex flex-col justify-between gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                    <Building2 className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <ArrowRight
                    className="w-4 h-4 text-slate-400 group-hover:text-blue-600 group-hover:translate-x-0.5 transition-all"
                    aria-hidden="true"
                  />
                </div>

                <div>
                  <div className="text-[14.5px] font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                    {sub.name}
                  </div>
                  <div className="mt-2 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11.5px]">
                    <span className="font-mono text-slate-500">
                      DEP-{String(sub.departmentId).padStart(2, '0')}
                    </span>
                    <span className="font-semibold text-blue-600">Ver unidad →</span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Tarjeta inferior con 3 pestañas: Series Documentales vs Expedientes vs Trabajadores Asignados */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Pestañas */}
          <div className="flex flex-wrap items-center gap-2 border-b lg:border-b-0 border-slate-100 pb-2 lg:pb-0">
            <button
              type="button"
              onClick={() => handleTabSwitch('SERIES')}
              className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                activeTab === 'SERIES'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              Series Documentales ({departmentSeries.length})
            </button>

            <button
              type="button"
              onClick={() => handleTabSwitch('EXPEDIENTS')}
              className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'EXPEDIENTS'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <FolderKanban className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Expedientes del Área ({departmentExpedients.length})</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabSwitch('COLLABORATORS')}
              className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'COLLABORATORS'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>Trabajadores Asignados</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                  activeTab === 'COLLABORATORS'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {collaborators.length}
              </span>
            </button>
          </div>

          {/* Controles de filtrado por pestaña */}
          {activeTab === 'SERIES' && (
            <div className="flex flex-wrap items-center gap-2.5">
              {serieQueryParam && (
                <button
                  type="button"
                  onClick={clearSerieParam}
                  className="px-2.5 py-1 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11.5px] font-semibold cursor-pointer"
                >
                  Serie: {serieQueryParam} ×
                </button>
              )}

              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={seriesLocalSearch}
                  onChange={(e) => setSeriesLocalSearch(e.target.value)}
                  placeholder="Buscar por serie o descripción..."
                  className="h-9 pl-8 pr-3 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 outline-none w-56"
                />
              </div>

              <select
                value={seriesValueFilter}
                onChange={(e) =>
                  setSeriesValueFilter(e.target.value as SeriesValueFilter)
                }
                aria-label="Filtrar por valor documental"
                className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] font-medium text-slate-700 outline-none cursor-pointer"
              >
                <option value="ALL">Todos los Valores</option>
                <option value="LEGAL_FINANCIAL">Legal / Financiero</option>
                <option value="TECHNICAL_OPERATIVE">Técnico / Operativo</option>
                <option value="ADMINISTRATIVE_HR">Administrativo / RRHH</option>
              </select>
            </div>
          )}

          {activeTab === 'COLLABORATORS' && (
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={collabLocalSearch}
                  onChange={(e) => setCollabLocalSearch(e.target.value)}
                  placeholder="Buscar trabajador, DNI o correo..."
                  className="h-9 pl-8 pr-3 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 outline-none w-56"
                />
              </div>

              <select
                value={collabStatusFilter}
                onChange={(e) =>
                  setCollabStatusFilter(e.target.value as CollaboratorStatusFilter)
                }
                aria-label="Filtrar por estado de trabajador"
                className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] font-medium text-slate-700 outline-none cursor-pointer"
              >
                <option value="ALL">Todos los Estados</option>
                <option value="ACTIVE">Activos</option>
                <option value="INACTIVE">Inactivos</option>
              </select>

              {policy.canCreateAccounts && (
                <button
                  type="button"
                  onClick={() =>
                    navigate(`/personal/nuevo?departmentId=${department.departmentId}`)
                  }
                  className="h-9 px-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>+ Nuevo Trabajador</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Tab 1: Series Documentales del Departamento */}
        {activeTab === 'SERIES' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5 whitespace-nowrap">Código de Serie</th>
                  <th className="py-3.5 px-4">Nombre de la Serie</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Unidad Orgánica</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Valor Documental</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Plazo de Retención</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Expedientes y Nivel</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">
                    Opciones de Serie
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {isLoadingSeries ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-5 text-center text-slate-500">
                      Cargando series documentales del departamento...
                    </td>
                  </tr>
                ) : filteredSeries.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-5 text-center text-slate-500">
                      {departmentSeries.length === 0
                        ? 'Esta unidad orgánica no tiene series documentales registradas.'
                        : 'No se encontraron series documentales para los filtros aplicados.'}
                    </td>
                  </tr>
                ) : (
                  filteredSeries.map((serie) => {
                    const isSubDepartmentSeries =
                      serie.departmentId !== department.departmentId;
                    return (
                      <tr
                        key={serie.seriesId}
                        onClick={() => navigate(`/series/${serie.documentSeriesId}`)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-4 px-5 whitespace-nowrap">
                          <span className="inline-flex items-center px-2.5 py-1 rounded bg-[#131C2E] text-white font-mono text-[11px] font-bold">
                            {serie.seriesCode}
                          </span>
                        </td>

                        <td className="py-4 px-4 max-w-[300px]">
                          <div className="font-semibold text-slate-900">{serie.name}</div>
                          <div className="text-[12px] text-slate-500 mt-0.5 line-clamp-1">
                            {serie.description}
                          </div>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold ${
                              isSubDepartmentSeries
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-slate-100 border-slate-200 text-slate-700'
                            }`}
                          >
                            <Building2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>{serie.departmentName}</span>
                          </span>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-blue-50 border border-blue-200/80 text-blue-700 text-[11.5px] font-semibold">
                            {serie.documentaryValueLabel}
                          </span>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span className="font-bold text-slate-900">
                            {serie.retentionYearsLabel}
                          </span>{' '}
                          <span className="text-slate-500 text-[12px]">
                            {serie.retentionDetail}
                          </span>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <div className="flex flex-col gap-1 items-start">
                            <span className="inline-flex items-center gap-1 text-slate-700 text-[12px] font-medium">
                              <FolderClosed
                                className="w-3.5 h-3.5 text-slate-400"
                                aria-hidden="true"
                              />
                              <span>{serie.associatedExpedientsCount} expedientes</span>
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded border text-[10px] font-bold ${maxAbacMeta.badgeClass}`}
                            >
                              Nivel: {maxAbacMeta.label}
                            </span>
                          </div>
                        </td>

                        <td
                          className="py-4 px-5 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                navigate(`/series/${serie.documentSeriesId}`)
                              }
                              className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-[11.5px] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <span>Ver Expedientes</span>
                              <ArrowRight className="w-3 h-3" aria-hidden="true" />
                            </button>

                            {canCreateExpedient && (
                              <button
                                type="button"
                                onClick={() => {
                                  setPreselectedSeriesId(
                                    serie.documentSeriesId || serie.seriesId
                                  );
                                  setIsNewExpedientOpen(true);
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11.5px] inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3 h-3" aria-hidden="true" />
                                <span>Crear Expediente</span>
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
          </div>
        )}

        {/* Tab 2: Expedientes del Departamento */}
        {activeTab === 'EXPEDIENTS' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5 whitespace-nowrap">Código Expediente</th>
                  <th className="py-3.5 px-4">Título del Expediente</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Unidad Orgánica</th>
                  <th className="py-3.5 px-4">Serie Documental</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Nivel de Acceso</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">
                    Opciones de Expediente
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {isLoadingExpedients ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-5 text-center text-slate-500">
                      Cargando expedientes del departamento...
                    </td>
                  </tr>
                ) : departmentExpedients.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-10 px-5 text-center text-slate-500">
                      No hay expedientes registrados en este departamento ni en sus
                      unidades dependientes.
                    </td>
                  </tr>
                ) : (
                  departmentExpedients.map((exp) => {
                    const canAccessExp = policy.canAccessConfidentiality(
                      exp.confidentiality
                    );
                    const confMeta = CONFIDENTIALITY_META[exp.confidentiality];
                    const isClosed = exp.status === 'CLOSED';
                    const isSubDepartmentExp =
                      exp.departmentId !== department.departmentId;

                    return (
                      <tr
                        key={exp.expedientId}
                        onClick={() => navigate(`/expedientes/${exp.expedientId}`)}
                        className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                      >
                        <td className="py-4 px-5 whitespace-nowrap">
                          <span className="inline-flex items-center px-2.5 py-1 rounded bg-emerald-950 text-emerald-300 font-mono text-[11px] font-bold">
                            {exp.expedientCode}
                          </span>
                        </td>

                        <td className="py-4 px-4">
                          <div className="font-semibold text-slate-900">{exp.title}</div>
                          <div className="text-[11.5px] text-slate-500 line-clamp-1">
                            {exp.description ||
                              `${exp.documentsCount} documentos registrados en custodia`}
                          </div>
                        </td>

                        <td className="py-4 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold ${
                              isSubDepartmentExp
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-slate-100 border-slate-200 text-slate-700'
                            }`}
                          >
                            <Building2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>{exp.departmentName}</span>
                          </span>
                        </td>

                        <td className="py-4 px-4">
                          <span className="font-mono text-[11.5px] font-semibold text-blue-700">
                            {exp.seriesCode}
                          </span>
                          <div className="text-[12px] text-slate-600">{exp.seriesName}</div>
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
                              <span>Abrir Documentos</span>
                            </button>

                            {policy.canCreateDocuments && canAccessExp && !isClosed && (
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(`/expedientes/${exp.expedientId}?upload=1`)
                                }
                                className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Subir Documento</span>
                              </button>
                            )}

                            {!isClosed && canCloseExpedient && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleCloseExpedient(
                                    exp.expedientId,
                                    exp.expedientCode
                                  )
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
          </div>
        )}

        {/* Tab 3: Trabajadores Asignados */}
        {activeTab === 'COLLABORATORS' && (
          <div className="overflow-x-auto">
            {collaboratorsError ? (
              <div className="p-6 text-[13px] text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {collaboratorsError instanceof ApiError
                    ? collaboratorsError.userMessage
                    : 'No se pudieron cargar los trabajadores del departamento.'}
                </span>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-5">Trabajador</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">DNI</th>
                    <th className="py-3.5 px-4">Correo Institucional</th>
                    <th className="py-3.5 px-4">Cargo</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Adscripción</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Estado</th>
                    {(policy.canUpdateUsers || policy.canCreateAccounts) && (
                      <th className="py-3.5 px-5 text-right whitespace-nowrap">
                        Acción
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {isLoadingCollaborators ? (
                    <tr>
                      <td colSpan={7} className="py-8 px-5 text-center text-slate-500">
                        Cargando trabajadores del departamento...
                      </td>
                    </tr>
                  ) : filteredCollaborators.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 px-5 text-center text-slate-500">
                        No hay trabajadores asignados que coincidan con el filtro.
                      </td>
                    </tr>
                  ) : (
                    filteredCollaborators.map((user) => {
                      const primary = isPrimaryInDepartment(
                        user,
                        department.departmentId
                      );
                      return (
                        <tr
                          key={user.userId}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <span className="w-8 h-8 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold flex items-center justify-center shrink-0">
                                {getUserInitials(user.fullName, user.firstNames, user.lastNames)}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 truncate">
                                  {user.fullName}
                                </div>
                                <div className="text-[11.5px] text-slate-500 font-mono">
                                  @{user.username}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11.5px] text-slate-700">
                              {user.documentNumber}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 text-slate-700">{user.email}</td>

                          <td className="py-3.5 px-4 text-slate-700 font-medium">
                            {user.businessProfileName || 'Trabajador Institucional'}
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                                primary
                                  ? 'bg-blue-50 border-blue-200 text-blue-700'
                                  : 'bg-slate-100 border-slate-200 text-slate-700'
                              }`}
                            >
                              {primary ? 'Principal' : 'Secundario'}
                            </span>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                                user.isActive
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                  : 'bg-rose-50 border-rose-200 text-rose-700'
                              }`}
                            >
                              {user.isActive ? 'Activo' : 'Inactivo'}
                            </span>
                          </td>

                          {(policy.canUpdateUsers || policy.canCreateAccounts) && (
                            <td className="py-3.5 px-5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => setManagedCollaborator(user)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <UserCog className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Editar / Departamentos</span>
                              </button>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Modales */}
      {isNewExpedientOpen && (
        <NewExpedientModal
          isOpen={isNewExpedientOpen}
          department={department}
          seriesList={departmentSeries}
          initialSeriesCode={
            departmentSeries.find(
              (s) =>
                s.documentSeriesId === preselectedSeriesId ||
                s.seriesId === preselectedSeriesId
            )?.seriesCode
          }
          onCreated={(created) => {
            handleTabSwitch('EXPEDIENTS');
            setContextualBanner(
              `Expediente ${created.code} ("${created.title}") registrado en ${department.name}.`
            );
            setIsNewExpedientOpen(false);
          }}
          onClose={() => setIsNewExpedientOpen(false)}
        />
      )}

      {activeManagedCollaborator && (
        <ManageCollaboratorModal
          collaborator={activeManagedCollaborator}
          onUpdated={(updated) => {
            if (updated) {
              setManagedCollaborator(updated);
            }
          }}
          onClose={() => setManagedCollaborator(null)}
        />
      )}
    </div>
  );
};
