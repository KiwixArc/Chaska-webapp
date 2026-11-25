import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  KeyRound,
  Link2,
  Lock,
  Power,
  RefreshCw,
  Search,
  ShieldCheck,
  UserCheck,
  UserCog,
  UserPlus,
  Users,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ApiError } from '../../../core/api/apiError';
import {
  CONFIDENTIALITY_META,
  formatPermissionBadge,
  summarizeBusinessProfileAbac,
} from '../../../core/auth/policyCatalog';
import { useAuthorizationPolicy } from '../../../core/auth/useAuthorizationPolicy';
import { useShell } from '../../../shared/components/layout/shellContextDef';
import { getUserInitials } from '../../../shared/utils/userDisplay';
import {
  ManageCollaboratorModal,
  type ManageCollaboratorTab,
} from '../components/ManageCollaboratorModal';
import {
  buildOnboardingUrl,
  formatInvitationExpiry,
} from '../utils/onboardingUtils';
import {
  organizationQueryKeys,
  useAllBusinessProfiles,
  useAllDepartments,
  useAllUsers,
  useMyDepartments,
  useOnboardingInvitations,
} from '../hooks/useOrganizationQueries';
import { organizationService } from '../services/organizationService';
import type { UserResource } from '../types/organization.types';

type ActivePersonnelTab = 'DIRECTORY' | 'INVITATIONS' | 'PROFILES_CATALOG';
type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE';

/**
 * Centro de Gestión de Personal, Invitaciones y Catálogo de Cargos (`/personal`).
 *
 * Estructura la operación de RR.HH. y Administración en 3 pestañas:
 * - `DIRECTORY`: directorio institucional con filtros por búsqueda global, departamento, cargo y estado,
 *   edición vía {@link ManageCollaboratorModal} y activación/desactivación de cuentas (`ACCOUNTS_CREATE`).
 * - `INVITATIONS`: seguimiento de enlaces de incorporación de 12 horas vigentes/expirados/usados.
 * - `PROFILES_CATALOG`: consulta de cargos (`BusinessProfile`), roles y matriz de políticas ABAC.
 */
export const PersonnelManagementPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const policy = useAuthorizationPolicy();
  const { searchQuery, setSearchQuery, setSearchPlaceholder } = useShell();

  const {
    data: allUsers = [],
    isLoading: isLoadingUsers,
    isFetching: isFetchingUsers,
    error: usersError,
    refetch: refetchUsers,
  } = useAllUsers(policy.canReadUsers || policy.canUpdateUsers || policy.canCreateAccounts);

  const { data: allDepartments = [] } = useAllDepartments();
  const { data: myDepartments = [] } = useMyDepartments();
  const { data: businessProfiles = [], refetch: refetchProfiles } =
    useAllBusinessProfiles();
  const {
    data: onboardingInvitations = [],
    isLoading: isLoadingInvitations,
    refetch: refetchInvitations,
  } = useOnboardingInvitations(
    policy.canCreateAccounts || policy.canReadUsers || policy.canUpdateUsers
  );

  const [activeTab, setActiveTab] = useState<ActivePersonnelTab>('DIRECTORY');
  const [copiedInvitationId, setCopiedInvitationId] = useState<string | null>(null);
  const [localSearch, setLocalSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<string>('ALL');
  const [profileFilter, setProfileFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');

  const [managedCollaborator, setManagedCollaborator] = useState<UserResource | null>(
    null
  );
  const [manageInitialTab, setManageInitialTab] =
    useState<ManageCollaboratorTab>('PROFILE');
  const [actionBanner, setActionBanner] = useState<string | null>(null);

  useEffect(() => {
    setSearchPlaceholder('Buscar trabajador por nombre, DNI, usuario o correo...');
  }, [setSearchPlaceholder]);

  const effectiveDepartments =
    allDepartments.length > 0 ? allDepartments : myDepartments;

  const filteredUsers = useMemo(() => {
    const query = (localSearch || searchQuery).trim().toLowerCase();

    return allUsers.filter((user) => {
      if (statusFilter === 'ACTIVE' && !user.isActive) return false;
      if (statusFilter === 'INACTIVE' && user.isActive) return false;

      if (departmentFilter !== 'ALL') {
        const targetDeptId = Number(departmentFilter);
        const inPrimary = user.departmentId === targetDeptId;
        const inSecondary = Boolean(
          user.departments?.some((d) => d.departmentId === targetDeptId)
        );
        if (!inPrimary && !inSecondary) return false;
      }

      if (profileFilter !== 'ALL') {
        const currentProfileName = (user.businessProfileName || '').toLowerCase();
        if (currentProfileName !== profileFilter.toLowerCase()) return false;
      }

      if (!query) return true;

      return (
        user.fullName.toLowerCase().includes(query) ||
        user.documentNumber.toLowerCase().includes(query) ||
        user.username.toLowerCase().includes(query) ||
        user.email.toLowerCase().includes(query) ||
        (user.departmentName || '').toLowerCase().includes(query)
      );
    });
  }, [
    allUsers,
    localSearch,
    searchQuery,
    statusFilter,
    departmentFilter,
    profileFilter,
  ]);

  const hasDirectoryFilters =
    Boolean(localSearch.trim()) ||
    Boolean(searchQuery.trim()) ||
    departmentFilter !== 'ALL' ||
    profileFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  const handleClearDirectoryFilters = () => {
    setLocalSearch('');
    setSearchQuery('');
    setDepartmentFilter('ALL');
    setProfileFilter('ALL');
    setStatusFilter('ALL');
  };

  const activeManagedCollaborator = useMemo(() => {
    if (!managedCollaborator) return null;
    return (
      allUsers.find((u) => u.userId === managedCollaborator.userId) ??
      managedCollaborator
    );
  }, [allUsers, managedCollaborator]);

  const activeUsersCount = useMemo(
    () => allUsers.filter((u) => u.isActive).length,
    [allUsers]
  );

  const pendingInvitationsCount = useMemo(
    () => onboardingInvitations.filter((inv) => inv.status === 'PENDING').length,
    [onboardingInvitations]
  );

  const handleCopyInvitationLink = async (invitationId: string, onboardingPath: string) => {
    const url = buildOnboardingUrl(onboardingPath);
    try {
      await navigator.clipboard.writeText(url);
      setCopiedInvitationId(invitationId);
      window.setTimeout(() => setCopiedInvitationId(null), 2500);
    } catch {
      setActionBanner(`Enlace de activación: ${url}`);
    }
  };

  const coveredDepartmentsCount = useMemo(() => {
    const set = new Set<number>();
    for (const u of allUsers) {
      if (u.departmentId) set.add(u.departmentId);
      for (const d of u.departments || []) {
        set.add(d.departmentId);
      }
    }
    return set.size || effectiveDepartments.length;
  }, [allUsers, effectiveDepartments.length]);

  const handleQuickToggleStatus = async (user: UserResource) => {
    if (!policy.canCreateAccounts) return;
    setActionBanner(null);
    try {
      await organizationService.updateAccountStatus(user.accountId, !user.isActive);
      await queryClient.invalidateQueries({ queryKey: organizationQueryKeys.all });
      setActionBanner(
        !user.isActive
          ? `Cuenta de ${user.fullName} (@${user.username}) reactivada.`
          : `Cuenta de ${user.fullName} (@${user.username}) desactivada.`
      );
    } catch (err: unknown) {
      setActionBanner(
        err instanceof ApiError
          ? err.userMessage
          : 'No se pudo cambiar el estado de la cuenta.'
      );
    }
  };

  const openManageModal = (user: UserResource, tab: ManageCollaboratorTab) => {
    setManageInitialTab(tab);
    setManagedCollaborator(user);
  };

  return (
    <div className="space-y-6">
      {/* Encabezado */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-[23px] sm:text-[25px] font-bold text-slate-900 tracking-tight">
              Gestión de Trabajadores
            </h1>
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10.5px] font-bold uppercase tracking-wider">
              {policy.businessProfileName}
            </span>
          </div>
          <p className="text-[13px] text-slate-500 mt-1">
            Administración del directorio de trabajadores, asignación de áreas y
            gestión de cuentas y cargos institucionales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              void refetchUsers();
              void refetchProfiles();
              void refetchInvitations();
            }}
            disabled={isFetchingUsers}
            className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[13px] font-medium text-slate-700 inline-flex items-center gap-2 shadow-2xs transition-colors cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 text-slate-500 ${
                isFetchingUsers ? 'animate-spin' : ''
              }`}
              aria-hidden="true"
            />
            <span>Actualizar</span>
          </button>

          {policy.canCreateAccounts && (
            <button
              type="button"
              onClick={() => navigate('/personal/nuevo')}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 text-white text-[13px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <UserPlus className="w-4 h-4" aria-hidden="true" />
              <span>+ Nuevo Trabajador</span>
            </button>
          )}
        </div>
      </div>

      {/* KPIs de Personal */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs flex items-start justify-between">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Total Trabajadores
            </div>
            <div className="text-[28px] font-bold text-slate-900 mt-2 tabular-nums leading-none">
              {allUsers.length}
            </div>
            <div className="text-[11.5px] text-slate-500 mt-1.5">
              Directorio institucional registrado
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
            <Users className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs flex items-start justify-between">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Cuentas Activas
            </div>
            <div className="text-[28px] font-bold text-emerald-600 mt-2 tabular-nums leading-none">
              {activeUsersCount}
            </div>
            <div className="text-[11.5px] text-emerald-700 font-medium mt-1.5">
              Habilitadas con DNIe
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-600 flex items-center justify-center">
            <UserCheck className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs flex items-start justify-between">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Cargos Institucionales
            </div>
            <div className="text-[28px] font-bold text-indigo-600 mt-2 tabular-nums leading-none">
              {businessProfiles.length}
            </div>
            <div className="text-[11.5px] text-slate-500 mt-1.5">
              Perfiles y niveles de acceso
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 text-indigo-600 flex items-center justify-center">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>

        <div className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs flex items-start justify-between">
          <div>
            <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
              Departamentos Cubiertos
            </div>
            <div className="text-[28px] font-bold text-amber-600 mt-2 tabular-nums leading-none">
              {coveredDepartmentsCount}
            </div>
            <div className="text-[11.5px] text-slate-500 mt-1.5">
              Unidades orgánicas con personal
            </div>
          </div>
          <span className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-100 text-amber-600 flex items-center justify-center">
            <Building2 className="w-5 h-5" aria-hidden="true" />
          </span>
        </div>
      </div>

      {actionBanner && (
        <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-[12.5px] text-blue-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
            <span>{actionBanner}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            className="text-[11.5px] font-semibold text-blue-700 hover:underline cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Contenedor Principal con Pestañas: Directorio de Trabajadores vs Catálogo de Cargos */}
      <div className="bg-white rounded-xl border border-slate-200/80 shadow-2xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/80 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('DIRECTORY')}
              className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'DIRECTORY'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <span>Directorio de Trabajadores</span>
              <span
                className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                  activeTab === 'DIRECTORY'
                    ? 'bg-white/20 text-white'
                    : 'bg-slate-100 text-slate-700'
                }`}
              >
                {filteredUsers.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('INVITATIONS')}
              className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'INVITATIONS'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <Link2 className="w-4 h-4" aria-hidden="true" />
              <span>Enlaces de Activación (12h)</span>
              {pendingInvitationsCount > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold ${
                    activeTab === 'INVITATIONS'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-amber-100 text-amber-800'
                  }`}
                >
                  {pendingInvitationsCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('PROFILES_CATALOG')}
              className={`px-3.5 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                activeTab === 'PROFILES_CATALOG'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
              <span>Catálogo de Cargos y Permisos</span>
            </button>
          </div>

          {activeTab === 'DIRECTORY' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <label htmlFor="personnel-search" className="sr-only">
                  Buscar trabajador
                </label>
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  id="personnel-search"
                  name="personnelSearch"
                  type="search"
                  value={localSearch}
                  onChange={(e) => setLocalSearch(e.target.value)}
                  placeholder="Nombre, DNI, @usuario..."
                  className="h-9 pl-8 pr-3 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] text-slate-800 placeholder:text-slate-400 focus:bg-white focus:border-blue-500 outline-none w-52"
                />
              </div>

              <label htmlFor="personnel-department-filter" className="sr-only">
                Filtrar por departamento
              </label>
              <select
                id="personnel-department-filter"
                name="departmentFilter"
                value={departmentFilter}
                onChange={(e) => setDepartmentFilter(e.target.value)}
                aria-label="Filtrar por departamento"
                className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] font-medium text-slate-700 outline-none cursor-pointer"
              >
                <option value="ALL">Todos los Departamentos</option>
                {effectiveDepartments.map((d) => (
                  <option key={d.departmentId} value={String(d.departmentId)}>
                    {d.name}
                  </option>
                ))}
              </select>

              <label htmlFor="personnel-profile-filter" className="sr-only">
                Filtrar por cargo
              </label>
              <select
                id="personnel-profile-filter"
                name="profileFilter"
                value={profileFilter}
                onChange={(e) => setProfileFilter(e.target.value)}
                aria-label="Filtrar por cargo"
                className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] font-medium text-slate-700 outline-none cursor-pointer"
              >
                <option value="ALL">Todos los Cargos</option>
                {businessProfiles.map((bp) => (
                  <option key={bp.businessProfileId} value={bp.businessProfileName}>
                    {bp.businessProfileName}
                  </option>
                ))}
              </select>

              <label htmlFor="personnel-status-filter" className="sr-only">
                Filtrar por estado
              </label>
              <select
                id="personnel-status-filter"
                name="statusFilter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                aria-label="Filtrar por estado"
                className="h-9 px-3 rounded-lg bg-slate-50 border border-slate-200 text-[12.5px] font-medium text-slate-700 outline-none cursor-pointer"
              >
                <option value="ALL">Todos los Estados</option>
                <option value="ACTIVE">Activos</option>
                <option value="INACTIVE">Inactivos</option>
              </select>
            </div>
          )}
        </div>

        {/* PESTAÑA 1: Directorio de Trabajadores */}
        {activeTab === 'DIRECTORY' && (
          <div className="overflow-x-auto">
            {usersError ? (
              <div className="p-6 text-[13px] text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>
                  {usersError instanceof ApiError
                    ? usersError.userMessage
                    : 'No se pudo cargar el directorio de trabajadores.'}
                </span>
              </div>
            ) : (
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3.5 px-5">Trabajador / Cuenta</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">DNI</th>
                    <th className="py-3.5 px-4">Cargo y Nivel de Acceso</th>
                    <th className="py-3.5 px-4">Departamentos Asignados</th>
                    <th className="py-3.5 px-4 whitespace-nowrap">Estado</th>
                    <th className="py-3.5 px-5 text-right whitespace-nowrap">
                      Acciones
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-[13px]">
                  {isLoadingUsers ? (
                    <tr>
                      <td colSpan={6} className="py-10 px-5 text-center text-slate-500">
                        Cargando directorio de trabajadores...
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-10 px-5 text-center text-slate-500">
                        <div className="flex flex-col items-center gap-2">
                          <span>
                            No se encontraron trabajadores con los criterios de búsqueda.
                          </span>
                          {hasDirectoryFilters && (
                            <button
                              type="button"
                              onClick={handleClearDirectoryFilters}
                              className="text-[12px] font-semibold text-blue-600 hover:text-blue-700 underline cursor-pointer"
                            >
                              Limpiar filtros
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((user) => {
                      const matchedBp = businessProfiles.find(
                        (bp) =>
                          bp.businessProfileId === user.businessProfileId ||
                          bp.businessProfileName.toLowerCase() ===
                            (user.businessProfileName || '').toLowerCase()
                      );
                      const bpAbac = matchedBp
                        ? summarizeBusinessProfileAbac(matchedBp)
                        : null;
                      const userDepts =
                        user.departments && user.departments.length > 0
                          ? user.departments
                          : [
                              {
                                departmentId: user.departmentId,
                                name: user.departmentName,
                                parentDepartmentId: null,
                                parentDepartmentName: null,
                                isPrimary: true,
                              },
                            ];

                      return (
                        <tr
                          key={user.userId}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <span className="w-9 h-9 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11.5px] font-bold flex items-center justify-center shrink-0">
                                {getUserInitials(
                                  user.fullName,
                                  user.firstNames,
                                  user.lastNames
                                )}
                              </span>
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900 truncate">
                                  {user.fullName}
                                </div>
                                <div className="text-[11.5px] text-slate-500 flex items-center gap-1.5">
                                  <span className="font-mono">@{user.username}</span>
                                  <span>·</span>
                                  <span className="truncate">{user.email}</span>
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3.5 px-4 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11.5px] font-semibold text-slate-700">
                              {user.documentNumber}
                            </span>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-col gap-1 items-start">
                              <span className="font-semibold text-slate-900 text-[12.5px]">
                                {user.businessProfileName ||
                                  matchedBp?.businessProfileName ||
                                  'Trabajador Institucional'}
                              </span>
                              {bpAbac && (
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${
                                      CONFIDENTIALITY_META[bpAbac.maxSensitivity]
                                        .badgeClass
                                    }`}
                                  >
                                    Nivel:{' '}
                                    {
                                      CONFIDENTIALITY_META[bpAbac.maxSensitivity]
                                        .label
                                    }
                                  </span>
                                  {bpAbac.requiresPinReauth && (
                                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[9.5px] font-bold">
                                      <KeyRound
                                        className="w-2.5 h-2.5"
                                        aria-hidden="true"
                                      />
                                      <span>Requiere PIN</span>
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>

                          <td className="py-3.5 px-4">
                            <div className="flex flex-wrap gap-1.5">
                              {userDepts.map((dept) => {
                                const canNavigateDept = policy.canAccessDepartment(
                                  dept.departmentId
                                );
                                return canNavigateDept ? (
                                  <Link
                                    key={dept.departmentId}
                                    to={`/departamentos/${dept.departmentId}`}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium transition-colors ${
                                      dept.isPrimary
                                        ? 'bg-blue-50 border-blue-200 text-blue-700 hover:bg-blue-100 font-semibold'
                                        : 'bg-slate-100 border-slate-200 text-slate-600 hover:bg-slate-200'
                                    }`}
                                  >
                                    <Building2
                                      className="w-3 h-3 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>{dept.name}</span>
                                    {dept.isPrimary && (
                                      <span className="text-[9.5px] uppercase font-bold opacity-80">
                                        (Principal)
                                      </span>
                                    )}
                                  </Link>
                                ) : (
                                  <span
                                    key={dept.departmentId}
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-medium ${
                                      dept.isPrimary
                                        ? 'bg-blue-50/70 border-blue-200/80 text-blue-700 font-semibold'
                                        : 'bg-slate-100 border-slate-200 text-slate-600'
                                    }`}
                                  >
                                    <Building2
                                      className="w-3 h-3 shrink-0"
                                      aria-hidden="true"
                                    />
                                    <span>{dept.name}</span>
                                    {dept.isPrimary && (
                                      <span className="text-[9.5px] uppercase font-bold opacity-80">
                                        (Principal)
                                      </span>
                                    )}
                                  </span>
                                );
                              })}
                            </div>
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

                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {(policy.canUpdateUsers || policy.canCreateAccounts) && (
                                <button
                                  type="button"
                                  onClick={() => openManageModal(user, 'PROFILE')}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <UserCog className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Gestionar</span>
                                </button>
                              )}

                              {policy.canCreateAccounts && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openManageModal(user, 'IAM_SECURITY')}
                                    title="Cambiar Cargo y Cuenta"
                                    className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-[11.5px] font-semibold cursor-pointer"
                                  >
                                    Cargo
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => void handleQuickToggleStatus(user)}
                                    title={
                                      user.isActive
                                        ? 'Desactivar cuenta'
                                        : 'Activar cuenta'
                                    }
                                    className={`p-1.5 rounded-lg border transition-colors cursor-pointer ${
                                      user.isActive
                                        ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                    }`}
                                  >
                                    <Power className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                </>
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
        )}

        {/* PESTAÑA 2: Enlaces de Activación (12 Horas) */}
        {activeTab === 'INVITATIONS' && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/60 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-5">Trabajador Invitado</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">DNI</th>
                  <th className="py-3.5 px-4">Cargo y Departamento</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Vigencia (12h)</th>
                  <th className="py-3.5 px-4 whitespace-nowrap">Estado</th>
                  <th className="py-3.5 px-5 text-right whitespace-nowrap">Enlace</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-[13px]">
                {isLoadingInvitations ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-5 text-center text-slate-500">
                      Cargando enlaces de incorporación...
                    </td>
                  </tr>
                ) : onboardingInvitations.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-5 text-center text-slate-500">
                      No hay enlaces de activación emitidos aún. Use "+ Nuevo Trabajador" para
                      generar un enlace de 12 horas.
                    </td>
                  </tr>
                ) : (
                  onboardingInvitations.map((inv) => {
                    const isCopied = copiedInvitationId === inv.invitationId;
                    const statusBadge =
                      inv.status === 'PENDING'
                        ? {
                            label: 'Pendiente',
                            cls: 'bg-amber-50 border-amber-200 text-amber-800',
                          }
                        : inv.status === 'CONSUMED'
                          ? {
                              label: 'Completado',
                              cls: 'bg-emerald-50 border-emerald-200 text-emerald-700',
                            }
                          : inv.status === 'EXPIRED'
                            ? {
                                label: 'Expirado (12h)',
                                cls: 'bg-rose-50 border-rose-200 text-rose-700',
                              }
                            : {
                                label: 'Reemplazado',
                                cls: 'bg-slate-100 border-slate-200 text-slate-600',
                              };

                    return (
                      <tr key={inv.invitationId} className="hover:bg-slate-50/70">
                        <td className="py-3.5 px-5">
                          <div className="font-semibold text-slate-900">{inv.fullName}</div>
                          <div className="text-[11.5px] text-slate-500">{inv.email}</div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-mono text-[11.5px] font-semibold text-slate-700">
                            {inv.documentNumber}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="font-semibold text-slate-900 text-[12.5px]">
                            {inv.businessProfileName}
                          </div>
                          <div className="text-[11.5px] text-slate-500">{inv.departmentName}</div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-[12px] text-slate-600">
                          <div className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                            <span>{formatInvitationExpiry(inv.expiresAt)}</span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${statusBadge.cls}`}
                          >
                            {statusBadge.label}
                          </span>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          {inv.status === 'PENDING' ? (
                            <button
                              type="button"
                              onClick={() =>
                                void handleCopyInvitationLink(
                                  inv.invitationId,
                                  inv.onboardingPath
                                )
                              }
                              className={`px-3 py-1.5 rounded-lg text-[11.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                                isCopied
                                  ? 'bg-emerald-600 text-white'
                                  : 'bg-blue-600 hover:bg-blue-700 text-white'
                              }`}
                            >
                              {isCopied ? (
                                <>
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Copiado</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Copiar Enlace</span>
                                </>
                              )}
                            </button>
                          ) : (
                            <span className="text-[11.5px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* PESTAÑA 3: Catálogo de Cargos y Permisos */}
        {activeTab === 'PROFILES_CATALOG' && (
          <div className="p-6 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-[14.5px] font-bold text-slate-900">
                  Catálogo Institucional de Cargos y Permisos
                </h2>
                <p className="text-[12px] text-slate-600 mt-0.5">
                  Cada cargo define el área asociada, sus funciones asignadas y el
                  nivel máximo de documentos que el trabajador puede consultar.
                </p>
              </div>
              <span className="px-3 py-1 rounded-full bg-white border border-slate-200 text-[11.5px] font-bold text-slate-700 shrink-0">
                {businessProfiles.length} Cargos Registrados
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {businessProfiles.map((bp) => {
                const summary = summarizeBusinessProfileAbac(bp);
                const maxMeta = CONFIDENTIALITY_META[summary.maxSensitivity];
                const isMyActiveProfile =
                  bp.businessProfileName.toLowerCase() ===
                  policy.businessProfileName.toLowerCase();

                return (
                  <div
                    key={bp.businessProfileId}
                    className={`rounded-xl border p-5 space-y-3.5 flex flex-col justify-between ${
                      isMyActiveProfile
                        ? 'border-blue-400 bg-blue-50/20 shadow-xs'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="space-y-2.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[15px] font-bold text-slate-900">
                              {bp.businessProfileName}
                            </span>
                            {isMyActiveProfile && (
                              <span className="px-2 py-0.5 rounded-full bg-blue-600 text-white text-[10px] font-bold">
                                Tu Cargo Actual
                              </span>
                            )}
                          </div>
                          <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700">
                            <Building2 className="w-3 h-3" aria-hidden="true" />
                            <span>
                              Departamento:{' '}
                              {bp.departmentName || 'Transversal a cualquier área'}
                            </span>
                          </div>
                          <p className="text-[12px] text-slate-600 mt-1">
                            {bp.description}
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${maxMeta.badgeClass}`}
                          >
                            <Lock className="w-3 h-3" aria-hidden="true" />
                            <span>Nivel: {maxMeta.label}</span>
                          </span>
                          {summary.requiresPinReauth && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                              <KeyRound className="w-3 h-3" aria-hidden="true" />
                              <span>Requiere PIN</span>
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Roles del perfil */}
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                          Funciones Asignadas ({bp.roles.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {bp.roles.map((r) => (
                            <span
                              key={r.roleId || r.roleName}
                              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-slate-900 text-white text-[11px] font-semibold"
                            >
                              <span>{r.description || r.roleName}</span>
                            </span>
                          ))}
                        </div>
                      </div>

                      {/* Permisos */}
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                          Acciones Habilitadas ({summary.allPermissions.length})
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {summary.allPermissions.map((perm) => {
                            const info = formatPermissionBadge(perm);
                            return (
                              <span
                                key={perm}
                                className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-[11px] text-blue-700 font-semibold"
                              >
                                {info.label}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {activeManagedCollaborator && (
        <ManageCollaboratorModal
          collaborator={activeManagedCollaborator}
          initialTab={manageInitialTab}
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
