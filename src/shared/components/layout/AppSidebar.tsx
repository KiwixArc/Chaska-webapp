import {
  Building2,
  ChevronDown,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  FolderClosed,
  FolderKanban,
  FolderOpen,
  Info,
  KeyRound,
  LayoutDashboard,
  ShieldCheck,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import {
  Link,
  useLocation,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import { useAuth } from '../../../core/auth/AuthProvider';
import { AuthorizationPolicyModal } from '../../../core/auth/AuthorizationPolicyModal';
import { CONFIDENTIALITY_META } from '../../../core/auth/policyCatalog';
import { useAuthorizationPolicy } from '../../../core/auth/useAuthorizationPolicy';
import { useKillAgent } from '../../../core/hardware/KillAgentProvider';
import {
  useCurrentUserProfile,
  useMyDepartments,
  useUserDocumentSeries,
  useUserExpedients,
} from '../../../features/organization/hooks/useOrganizationQueries';
import { resolvePrimaryDepartmentId } from '../../utils/userDisplay';
import { useShell } from './shellContextDef';

/**
 * Barra lateral dinámica de navegación institucional dentro de {@link AppShell}.
 *
 * Adapta las secciones visibles según el perfil de autorización (`useAuthorizationPolicy`):
 * - Inicio (`/dashboard`), áreas/departamentos asignados (`/departamentos/:departmentId`),
 *   series documentales (`/series/:seriesId`) y expedientes recientes (`/expedientes/:expedientId`).
 * - Sección de Gestión de Personal (`/personal`, `/personal/nuevo`) visible con permisos de directorio/RR.HH.
 * - Accesos de auditoría PKI (`/dashboard?vista=auditoria`) y apertura de {@link AuthorizationPolicyModal}.
 */
export const AppSidebar: React.FC = () => {
  const { session } = useAuth();
  const policy = useAuthorizationPolicy();
  const { isConnected, hardwareStatus } = useKillAgent();
  const { data: currentUser } = useCurrentUserProfile();
  const { data: myDepartments = [], isLoading: isLoadingDepts } = useMyDepartments();

  const { isMobileSidebarOpen, setMobileSidebarOpen, setSearchQuery } = useShell();
  const location = useLocation();
  const params = useParams<{
    departmentId?: string;
    seriesId?: string;
    expedientId?: string;
  }>();
  const [searchParams] = useSearchParams();

  const [departmentsOpen, setDepartmentsOpen] = useState(true);
  const [seriesOpen, setSeriesOpen] = useState(true);
  const [expedientsOpen, setExpedientsOpen] = useState(true);
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);

  const canAccessHrPersonnel =
    policy.canReadUsers || policy.canUpdateUsers || policy.canCreateAccounts;

  const canAccessSeries =
    policy.canCreateDocuments ||
    policy.canReviewDocuments ||
    policy.canSignDocuments ||
    policy.canManageOrganizations;

  const canAccessExpedients =
    policy.canCreateDocuments ||
    policy.canReviewDocuments ||
    policy.canSignDocuments;

  const canAccessAuditPki = policy.canReadAudit;

  const {
    data: sidebarSeries = [],
    isLoading: isLoadingSeries,
  } = useUserDocumentSeries(Boolean(session) && canAccessSeries);

  const {
    data: sidebarExpedients = [],
    isLoading: isLoadingExpedients,
  } = useUserExpedients(Boolean(session) && canAccessExpedients);

  if (!session) return null;

  const uniqueDepartments = Array.from(
    new Map(myDepartments.map((dept) => [dept.departmentId, dept])).values()
  );
  const nestedDepartmentIds = new Set<number>();
  for (const dept of uniqueDepartments) {
    for (const sub of dept.subDepartments || []) {
      nestedDepartmentIds.add(sub.departmentId);
    }
  }
  const topLevelDepartments = uniqueDepartments.filter(
    (dept) => !nestedDepartmentIds.has(dept.departmentId)
  );

  const primaryDepartmentId = resolvePrimaryDepartmentId(
    currentUser,
    uniqueDepartments,
    session
  );

  const isDashboardRoute = location.pathname.startsWith('/dashboard');
  const isDepartmentsRoute = location.pathname.startsWith('/departamentos');
  const isSeriesRoute = location.pathname.startsWith('/series');
  const isExpedientsRoute = location.pathname.startsWith('/expedientes');
  const isPersonnelRoute = location.pathname === '/personal';
  const isCreateWorkerRoute = location.pathname.startsWith('/personal/nuevo');
  const currentViewMode = searchParams.get('vista');
  const activeTabParam = searchParams.get('tab');

  const activeDepartmentId = isDepartmentsRoute
    ? params.departmentId
      ? Number(params.departmentId)
      : primaryDepartmentId
    : null;

  const handleCloseMobile = () => setMobileSidebarOpen(false);

  const abacDarkMeta = CONFIDENTIALITY_META[policy.maxConfidentialityLevel];
  const hrBadgeLabel = policy.canCreateAccounts ? 'RR.HH.' : 'Directorio';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#131C2E] text-slate-300 select-none">
      {/* Cabecera móvil del drawer */}
      <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-800/80 lg:hidden">
        <span className="text-[13px] font-bold text-white tracking-tight">
          Menú Institucional
        </span>
        <button
          type="button"
          onClick={handleCloseMobile}
          className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          aria-label="Cerrar menú"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Contenido scrollable */}
      <nav
        className="flex-1 overflow-y-auto px-3 py-4 space-y-4"
        aria-label="Navegación principal"
      >
        {/* 1. Bandeja Principal — siempre visible */}
        <div>
          <Link
            to="/dashboard"
            onClick={() => {
              setSearchQuery('');
              handleCloseMobile();
            }}
            className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors ${
              isDashboardRoute && currentViewMode !== 'pki'
                ? 'bg-blue-600 text-white shadow-sm font-semibold'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Bandeja Principal</span>
          </Link>
        </div>

        {/* 2. Gestión de Trabajadores (/personal) + Nuevo Trabajador (/personal/nuevo) */}
        {canAccessHrPersonnel && (
          <div className="space-y-1">
            <Link
              to="/personal"
              onClick={() => {
                setSearchQuery('');
                handleCloseMobile();
              }}
              className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-[13px] font-medium transition-colors ${
                isPersonnelRoute
                  ? 'bg-blue-600 text-white shadow-sm font-semibold'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <UsersRound
                  className={`w-4 h-4 shrink-0 ${
                    isPersonnelRoute ? 'text-white' : 'text-cyan-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">Gestión de Trabajadores</span>
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold uppercase tracking-wide shrink-0 ${
                  isPersonnelRoute
                    ? 'bg-blue-500 text-white'
                    : 'bg-cyan-950/90 text-cyan-300 border border-cyan-800/70'
                }`}
              >
                {hrBadgeLabel}
              </span>
            </Link>

            {policy.canCreateAccounts && (
              <div className="pl-3">
                <Link
                  to="/personal/nuevo"
                  onClick={() => {
                    setSearchQuery('');
                    handleCloseMobile();
                  }}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-[12.5px] transition-colors ${
                    isCreateWorkerRoute
                      ? 'bg-blue-600 text-white font-semibold shadow-sm'
                      : 'text-slate-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <UserPlus
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isCreateWorkerRoute ? 'text-white' : 'text-cyan-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate">Nuevo Trabajador</span>
                </Link>
              </div>
            )}
          </div>
        )}

        {/* 3. Mis Departamentos — siempre visible, con sub-items dinámicos */}
        <div>
          <div className="flex items-center justify-between px-2 py-1.5">
            <Link
              to="/departamentos"
              onClick={() => {
                setSearchQuery('');
                handleCloseMobile();
              }}
              className="flex items-center gap-2 text-[12px] font-semibold text-slate-300 hover:text-white transition-colors"
            >
              {departmentsOpen ? (
                <FolderOpen className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              ) : (
                <FolderClosed className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              )}
              <span>Mis Departamentos</span>
            </Link>
            <button
              type="button"
              onClick={() => setDepartmentsOpen((prev) => !prev)}
              aria-label="Alternar lista de departamentos"
              className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
            >
              {departmentsOpen ? (
                <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              )}
            </button>
          </div>

          {departmentsOpen && (
            <div className="mt-1 space-y-1 pl-2">
              {isLoadingDepts && (
                <div className="space-y-1.5 px-2 py-1">
                  <div className="h-7 rounded-md bg-white/5 animate-pulse" />
                  <div className="h-7 rounded-md bg-white/5 animate-pulse w-4/5" />
                </div>
              )}

              {!isLoadingDepts && topLevelDepartments.length === 0 && (
                <Link
                  to="/departamentos"
                  onClick={() => {
                    setSearchQuery('');
                    handleCloseMobile();
                  }}
                  className={`flex items-center gap-2 px-3 py-2 rounded-lg text-[12.5px] transition-colors ${
                    isDepartmentsRoute && !activeTabParam
                      ? 'bg-blue-600 text-white font-semibold shadow-sm'
                      : 'text-slate-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">Mi Departamento</span>
                </Link>
              )}

              {topLevelDepartments.map((dept) => {
                const isActive =
                  isDepartmentsRoute &&
                  activeDepartmentId === dept.departmentId &&
                  activeTabParam !== 'series' &&
                  activeTabParam !== 'expedients';
                const showPrimaryBadge =
                  uniqueDepartments.length > 1 && dept.departmentId === primaryDepartmentId;
                const subDepts = dept.subDepartments || [];

                return (
                  <div key={dept.departmentId} className="space-y-0.5">
                    <Link
                      to={`/departamentos/${dept.departmentId}`}
                      onClick={() => {
                        setSearchQuery('');
                        handleCloseMobile();
                      }}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-[12.5px] transition-colors ${
                        isActive
                          ? 'bg-blue-600 text-white font-semibold shadow-sm'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <Building2
                          className={`w-3.5 h-3.5 shrink-0 ${
                            isActive ? 'text-white' : 'text-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="truncate">{dept.name}</span>
                      </span>
                      {showPrimaryBadge && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold shrink-0 ${
                            isActive
                              ? 'bg-blue-500/80 text-white'
                              : 'bg-slate-800 text-slate-300 border border-slate-700'
                          }`}
                        >
                          Principal
                        </span>
                      )}
                    </Link>

                    {subDepts.length > 0 && (
                      <div className="pl-4 space-y-0.5 border-l border-slate-800 ml-4">
                        {subDepts.map((sub) => {
                          const isSubActive =
                            isDepartmentsRoute &&
                            activeDepartmentId === sub.departmentId;
                          return (
                            <Link
                              key={sub.departmentId}
                              to={`/departamentos/${sub.departmentId}`}
                              onClick={() => {
                                setSearchQuery('');
                                handleCloseMobile();
                              }}
                              className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11.5px] transition-colors ${
                                isSubActive
                                  ? 'bg-blue-600/90 text-white font-semibold'
                                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
                              }`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-slate-500 shrink-0" />
                              <span className="truncate">{sub.name}</span>
                            </Link>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* 4. Series Documentales (/series/:seriesId) */}
        {canAccessSeries && (
          <div>
            <div className="flex items-center justify-between px-2 py-1.5">
              <Link
                to="/departamentos?tab=series"
                onClick={() => {
                  setSearchQuery('');
                  handleCloseMobile();
                }}
                className={`flex items-center gap-2 text-[12px] font-semibold transition-colors ${
                  (isDepartmentsRoute && activeTabParam === 'series') || isSeriesRoute
                    ? 'text-blue-400'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <FileSpreadsheet
                  className="w-4 h-4 text-blue-400 shrink-0"
                  aria-hidden="true"
                />
                <span>Series Documentales</span>
              </Link>
              <button
                type="button"
                onClick={() => setSeriesOpen((prev) => !prev)}
                aria-label="Alternar series documentales"
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                {seriesOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            {seriesOpen && (
              <div className="mt-1 space-y-1 pl-2">
                {isLoadingSeries ? (
                  <div className="space-y-1.5 px-2 py-1">
                    <div className="h-7 rounded-md bg-white/5 animate-pulse" />
                    <div className="h-7 rounded-md bg-white/5 animate-pulse w-4/5" />
                  </div>
                ) : sidebarSeries.length === 0 ? (
                  <div className="px-3 py-1.5 text-[11.5px] text-slate-500">
                    Sin series asignadas
                  </div>
                ) : (
                  sidebarSeries.map((serie) => {
                    const isActiveSerie =
                      isSeriesRoute && params.seriesId === serie.documentSeriesId;
                    return (
                      <Link
                        key={serie.documentSeriesId}
                        to={`/series/${serie.documentSeriesId}`}
                        onClick={() => {
                          setSearchQuery('');
                          handleCloseMobile();
                        }}
                        className={`flex items-start gap-2 px-3 py-2 rounded-lg text-[12px] transition-colors ${
                          isActiveSerie
                            ? 'bg-blue-600/90 text-white font-semibold'
                            : 'text-slate-300 hover:bg-white/5 hover:text-white'
                        }`}
                      >
                        <FileText
                          className={`w-3.5 h-3.5 shrink-0 mt-0.5 ${
                            isActiveSerie ? 'text-white' : 'text-slate-400'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="truncate leading-tight">{serie.name}</div>
                          <div
                            className={`text-[10px] truncate mt-0.5 ${
                              isActiveSerie ? 'text-blue-100' : 'text-slate-400'
                            }`}
                          >
                            {serie.seriesCode} · {serie.departmentName}
                          </div>
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* 5. Expedientes (/expedientes/:expedientId) */}
        {canAccessExpedients && (
          <div>
            <div className="flex items-center justify-between px-2 py-1.5">
              <Link
                to="/departamentos?tab=expedients"
                onClick={() => {
                  setSearchQuery('');
                  handleCloseMobile();
                }}
                className={`flex items-center gap-2 text-[12px] font-semibold transition-colors ${
                  (isDepartmentsRoute && activeTabParam === 'expedients') ||
                  isExpedientsRoute
                    ? 'text-emerald-400'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <FolderKanban
                  className="w-4 h-4 text-emerald-400 shrink-0"
                  aria-hidden="true"
                />
                <span>Expedientes</span>
              </Link>
              <button
                type="button"
                onClick={() => setExpedientsOpen((prev) => !prev)}
                aria-label="Alternar expedientes"
                className="p-1 rounded text-slate-400 hover:text-white cursor-pointer"
              >
                {expedientsOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>
            </div>

            {expedientsOpen && (
              <div className="mt-1 space-y-1 pl-2">
                {isLoadingExpedients ? (
                  <div className="space-y-1.5 px-2 py-1">
                    <div className="h-9 rounded-md bg-white/5 animate-pulse" />
                    <div className="h-9 rounded-md bg-white/5 animate-pulse w-4/5" />
                  </div>
                ) : sidebarExpedients.length === 0 ? (
                  <div className="px-3 py-1.5 text-[11.5px] text-slate-500">
                    Sin expedientes abiertos
                  </div>
                ) : (
                  sidebarExpedients.map((exp) => {
                    const isActiveExp =
                      isExpedientsRoute && params.expedientId === exp.expedientId;
                    return (
                      <Link
                        key={exp.expedientId}
                        to={`/expedientes/${exp.expedientId}`}
                        onClick={() => {
                          setSearchQuery('');
                          handleCloseMobile();
                        }}
                        className={`block px-3 py-2 rounded-lg transition-colors ${
                          isActiveExp
                            ? 'bg-emerald-700/80 text-white font-semibold'
                            : 'hover:bg-white/5 text-slate-300 hover:text-white'
                        }`}
                      >
                        <div
                          className={`flex items-center justify-between gap-1.5 text-[10.5px] font-mono ${
                            isActiveExp ? 'text-emerald-200' : 'text-emerald-400'
                          }`}
                        >
                          <span>{exp.code}</span>
                          <span className="font-sans text-[9.5px] text-slate-400 truncate">
                            {exp.departmentName}
                          </span>
                        </div>
                        <div className="text-[12px] font-medium truncate mt-0.5">
                          {exp.title}
                        </div>
                      </Link>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}

        {/* 6. Registro de Auditoría */}
        {canAccessAuditPki && (
          <div className="pt-2 border-t border-slate-800/80">
            <div className="px-2 pb-1.5 text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Control Interno
            </div>
            <Link
              to="/dashboard?vista=pki"
              onClick={handleCloseMobile}
              className={`flex items-center gap-2.5 px-3 py-2 rounded-lg text-[12.5px] transition-colors ${
                isDashboardRoute && currentViewMode === 'pki'
                  ? 'bg-blue-600 text-white font-semibold shadow-sm'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <ShieldCheck
                className="w-4 h-4 text-emerald-400 shrink-0"
                aria-hidden="true"
              />
              <span>Registro de Auditoría</span>
            </Link>
          </div>
        )}
      </nav>

      {/* Tarjeta de Cargo y Nivel de Acceso en el pie del Sidebar */}
      <div className="p-3 border-t border-slate-800/90 bg-[#0F1726] space-y-2.5">
        <div className="rounded-xl bg-slate-900/90 border border-slate-800 p-2.5 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Cargo / Perfil
              </div>
              <div
                className="text-[12px] font-bold text-white truncate mt-0.5"
                title={policy.businessProfileName}
              >
                {policy.businessProfileName}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsPolicyModalOpen(true)}
              title="Ver permisos de mi cargo"
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-blue-600 text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              <Info className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${abacDarkMeta.darkBadgeClass}`}
            >
              <span>Nivel: {abacDarkMeta.label}</span>
            </span>
            {policy.requiresPinStepUp && (
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-950/90 border border-amber-700/70 text-amber-300 text-[9.5px] font-semibold">
                <KeyRound className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Requiere PIN</span>
              </span>
            )}
          </div>
        </div>

        <div className="px-1 flex items-center justify-between text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-2">
            <span
              className={`w-2 h-2 rounded-full ${
                isConnected && hardwareStatus.cardPresent
                  ? 'bg-emerald-400'
                  : isConnected
                    ? 'bg-amber-400'
                    : 'bg-rose-400'
              }`}
              aria-hidden="true"
            />
            <span>Sesión Activa</span>
          </span>
          <button
            type="button"
            onClick={() => setIsPolicyModalOpen(true)}
            className="text-[10.5px] font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
          >
            Ver Permisos →
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Sidebar fijo en escritorio */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 border-r border-slate-800/80">
        {sidebarContent}
      </aside>

      {/* Drawer responsivo en móvil */}
      {isMobileSidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={handleCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw] h-full shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Modal Inspector de Permisos */}
      <AuthorizationPolicyModal
        isOpen={isPolicyModalOpen}
        onClose={() => setIsPolicyModalOpen(false)}
      />
    </>
  );
};
