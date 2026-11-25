import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  KeyRound,
  Lock,
  Plus,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCog,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { ApiError } from '../../../core/api/apiError';
import {
  CONFIDENTIALITY_META,
  formatPermissionBadge,
  summarizeBusinessProfileAbac,
} from '../../../core/auth/policyCatalog';
import { useAuthorizationPolicy } from '../../../core/auth/useAuthorizationPolicy';
import {
  organizationQueryKeys,
  useAllBusinessProfiles,
  useAllDepartments,
} from '../hooks/useOrganizationQueries';
import { organizationService } from '../services/organizationService';
import type { UserResource } from '../types/organization.types';

/** Pestañas disponibles dentro de {@link ManageCollaboratorModal}. */
export type ManageCollaboratorTab = 'PROFILE' | 'DEPARTMENTS' | 'IAM_SECURITY';

/**
 * Props del modal de gestión integral de un colaborador {@link ManageCollaboratorModal}.
 */
interface ManageCollaboratorModalProps {
  collaborator: UserResource | null;
  initialTab?: ManageCollaboratorTab;
  onClose: () => void;
  onUpdated?: (updated?: UserResource) => void;
}

/**
 * Modal multipestaña para administrar el perfil, adscripción departamental y gobernanza IAM de un trabajador.
 *
 * - Pestaña `PROFILE` (`USERS_UPDATE`): edición de nombres, apellidos, edad, género y correo.
 * - Pestaña `DEPARTMENTS` (`USERS_UPDATE`): cambio de departamento principal y gestión de secundarios.
 * - Pestaña `IAM_SECURITY` (`ACCOUNTS_CREATE`): reasignación de `BusinessProfile` y activación/desactivación de cuenta.
 */
export const ManageCollaboratorModal: React.FC<ManageCollaboratorModalProps> = ({
  collaborator,
  initialTab = 'PROFILE',
  onClose,
  onUpdated,
}) => {
  const queryClient = useQueryClient();
  const policy = useAuthorizationPolicy();
  const { data: allDepartments = [] } = useAllDepartments(Boolean(collaborator));
  const { data: businessProfiles = [] } = useAllBusinessProfiles(Boolean(collaborator));

  const [collaboratorOverride, setCollaboratorOverride] = useState<{
    sourceProp: UserResource | null;
    value: UserResource;
  } | null>(null);

  const liveCollaborator =
    collaboratorOverride && collaboratorOverride.sourceProp === collaborator
      ? collaboratorOverride.value
      : collaborator;

  const [activeTab, setActiveTab] = useState<ManageCollaboratorTab>(initialTab);

  // Estado local del trabajador editable
  const [firstNames, setFirstNames] = useState(collaborator?.firstNames ?? '');
  const [lastNames, setLastNames] = useState(collaborator?.lastNames ?? '');
  const [age, setAge] = useState(collaborator?.age ?? '30');
  const [gender, setGender] = useState(collaborator?.gender || 'MALE');
  const [email, setEmail] = useState(collaborator?.email ?? '');

  // Estado de departamentos
  const [selectedPrimaryDeptId, setSelectedPrimaryDeptId] = useState<number>(
    collaborator?.departmentId ?? 1
  );
  const [selectedSecondaryToAdd, setSelectedSecondaryToAdd] = useState<number>(0);

  // Estado de Cargo y Cuenta
  const matchedInitialProfileId = useMemo(() => {
    const target = liveCollaborator;
    if (target?.businessProfileId) return target.businessProfileId;
    if (target?.businessProfileName) {
      const found = businessProfiles.find(
        (bp) =>
          bp.businessProfileName.toLowerCase() ===
          target.businessProfileName?.toLowerCase()
      );
      if (found) return found.businessProfileId;
    }
    return businessProfiles[0]?.businessProfileId ?? 2;
  }, [liveCollaborator, businessProfiles]);

  const [selectedBusinessProfileId, setSelectedBusinessProfileId] = useState<number>(
    matchedInitialProfileId
  );

  const [isBusy, setIsBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!liveCollaborator) return null;

  const accountActive = liveCollaborator.isActive;

  const currentDepartments =
    liveCollaborator.departments && liveCollaborator.departments.length > 0
      ? liveCollaborator.departments
      : [
          {
            departmentId: liveCollaborator.departmentId,
            name: liveCollaborator.departmentName,
            parentDepartmentId: null,
            parentDepartmentName: null,
            isPrimary: true,
          },
        ];

  const availableSecondaryDepartments = allDepartments.filter(
    (d) => !currentDepartments.some((cd) => cd.departmentId === d.departmentId)
  );

  const selectedBusinessProfile =
    businessProfiles.find((bp) => bp.businessProfileId === selectedBusinessProfileId) ||
    businessProfiles.find((bp) => bp.businessProfileId === matchedInitialProfileId) ||
    businessProfiles[0] ||
    null;

  const selectedProfileAbac = selectedBusinessProfile
    ? summarizeBusinessProfileAbac(selectedBusinessProfile)
    : null;

  const refreshQueries = async () => {
    await queryClient.invalidateQueries({ queryKey: organizationQueryKeys.all });
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!policy.canUpdateUsers) {
      setErrorMsg('Su cargo no cuenta con permiso para actualizar datos de trabajadores.');
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const updated = await organizationService.updateUserProfile(liveCollaborator.userId, {
        firstNames: firstNames.trim(),
        lastNames: lastNames.trim(),
        age: String(age).trim(),
        gender: gender.trim(),
        email: email.trim().toLowerCase(),
      });
      setCollaboratorOverride({ sourceProp: collaborator, value: updated });
      await refreshQueries();
      setSuccessMsg('Datos personales del trabajador actualizados correctamente.');
      onUpdated?.(updated);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiError
          ? err.userMessage
          : 'Error al actualizar la ficha del trabajador.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleChangePrimaryDepartment = async () => {
    if (!policy.canUpdateUsers) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const updated = await organizationService.assignPrimaryDepartment(
        liveCollaborator.userId,
        selectedPrimaryDeptId
      );
      setCollaboratorOverride({ sourceProp: collaborator, value: updated });
      setSelectedPrimaryDeptId(updated.departmentId);
      await refreshQueries();
      setSuccessMsg('Departamento principal actualizado exitosamente.');
      onUpdated?.(updated);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiError
          ? err.userMessage
          : 'No se pudo reasignar el departamento principal.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleAddSecondaryDepartment = async () => {
    const targetDeptId =
      selectedSecondaryToAdd || availableSecondaryDepartments[0]?.departmentId;
    if (!targetDeptId || !policy.canUpdateUsers) return;

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const updated = await organizationService.addSecondaryDepartment(
        liveCollaborator.userId,
        targetDeptId
      );
      setCollaboratorOverride({ sourceProp: collaborator, value: updated });
      await refreshQueries();
      setSelectedSecondaryToAdd(0);
      setSuccessMsg('Unidad adicional asignada al trabajador.');
      onUpdated?.(updated);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiError
          ? err.userMessage
          : 'No se pudo agregar el departamento adicional.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleRemoveSecondaryDepartment = async (deptId: number) => {
    if (!policy.canUpdateUsers) return;
    setErrorMsg(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const updated = await organizationService.removeSecondaryDepartment(
        liveCollaborator.userId,
        deptId
      );
      setCollaboratorOverride({ sourceProp: collaborator, value: updated });
      await refreshQueries();
      setSuccessMsg('Unidad adicional desvinculada del trabajador.');
      onUpdated?.(updated);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiError
          ? err.userMessage
          : 'No se pudo desvincular el departamento adicional.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleUpdateBusinessProfile = async () => {
    if (!policy.canCreateAccounts) {
      setErrorMsg(
        'Solo la Jefatura o Gerencia de Recursos Humanos puede cambiar el cargo institucional de un trabajador.'
      );
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      const nextProfileId =
        selectedBusinessProfile?.businessProfileId ?? selectedBusinessProfileId;
      await organizationService.updateAccountBusinessProfile(
        liveCollaborator.accountId,
        nextProfileId
      );
      setCollaboratorOverride({
        sourceProp: collaborator,
        value: {
          ...liveCollaborator,
          businessProfileId: nextProfileId,
          businessProfileName:
            selectedBusinessProfile?.businessProfileName ??
            liveCollaborator.businessProfileName,
        },
      });
      await refreshQueries();
      setSuccessMsg(
        `Cargo actualizado a "${selectedBusinessProfile?.businessProfileName}".`
      );
      onUpdated?.();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiError
          ? err.userMessage
          : 'No se pudo actualizar el cargo del trabajador.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleAccountStatus = async (nextActive: boolean) => {
    if (!policy.canCreateAccounts) {
      setErrorMsg(
        'Solo la Jefatura o Gerencia de Recursos Humanos puede activar o desactivar cuentas.'
      );
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsBusy(true);
    try {
      await organizationService.updateAccountStatus(liveCollaborator.accountId, nextActive);
      setCollaboratorOverride({
        sourceProp: collaborator,
        value: { ...liveCollaborator, isActive: nextActive },
      });
      await refreshQueries();
      setSuccessMsg(
        nextActive
          ? `Cuenta de @${liveCollaborator.username} reactivada.`
          : `Cuenta de @${liveCollaborator.username} desactivada.`
      );
      onUpdated?.();
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiError
          ? err.userMessage
          : 'No se pudo cambiar el estado de la cuenta.'
      );
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="manage-collab-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[740px] max-h-[92vh] rounded-2xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-slate-200 bg-[#131C2E] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-400/30 text-blue-400 flex items-center justify-center shrink-0">
              <UserCog className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-blue-400 font-bold">
                  DNI {liveCollaborator.documentNumber} · @{liveCollaborator.username}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    accountActive
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-rose-500/20 text-rose-300 border border-rose-500/30'
                  }`}
                >
                  {accountActive ? 'Activo' : 'Inactivo'}
                </span>
              </div>
              <h2
                id="manage-collab-title"
                className="text-[16px] font-bold text-white truncate"
              >
                Administrar Trabajador: {liveCollaborator.fullName}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Pestañas */}
        <div className="px-6 pt-3 border-b border-slate-200 bg-slate-50 flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('PROFILE');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`px-3.5 py-2 rounded-t-lg text-[12.5px] font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'PROFILE'
                ? 'border-blue-600 text-blue-700 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            1. Datos Personales
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('DEPARTMENTS');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`px-3.5 py-2 rounded-t-lg text-[12.5px] font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === 'DEPARTMENTS'
                ? 'border-blue-600 text-blue-700 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            2. Departamentos Asignados ({currentDepartments.length})
          </button>

          <button
            type="button"
            onClick={() => {
              setActiveTab('IAM_SECURITY');
              setErrorMsg(null);
              setSuccessMsg(null);
            }}
            className={`px-3.5 py-2 rounded-t-lg text-[12.5px] font-semibold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
              activeTab === 'IAM_SECURITY'
                ? 'border-blue-600 text-blue-700 bg-white'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>3. Cargo y Estado de Cuenta</span>
            {!policy.canCreateAccounts && (
              <Lock className="w-3 h-3 text-amber-600" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Contenido scrollable */}
        <div className="p-6 overflow-y-auto space-y-5 text-[13px]">
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] text-rose-800 flex items-start gap-2.5">
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{successMsg}</span>
            </div>
          )}

          {/* TAB 1: Datos Personales */}
          {activeTab === 'PROFILE' && (
            <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="collab-first-names"
                    className="block text-[12px] font-semibold text-slate-700 mb-1"
                  >
                    Nombres
                  </label>
                  <input
                    id="collab-first-names"
                    name="firstNames"
                    type="text"
                    required
                    disabled={!policy.canUpdateUsers || isBusy}
                    value={firstNames}
                    onChange={(e) => setFirstNames(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 disabled:bg-slate-100 focus:border-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="collab-last-names"
                    className="block text-[12px] font-semibold text-slate-700 mb-1"
                  >
                    Apellidos
                  </label>
                  <input
                    id="collab-last-names"
                    name="lastNames"
                    type="text"
                    required
                    disabled={!policy.canUpdateUsers || isBusy}
                    value={lastNames}
                    onChange={(e) => setLastNames(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 disabled:bg-slate-100 focus:border-blue-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="collab-email"
                    className="block text-[12px] font-semibold text-slate-700 mb-1"
                  >
                    Correo Electrónico Institucional
                  </label>
                  <input
                    id="collab-email"
                    name="email"
                    type="email"
                    required
                    disabled={!policy.canUpdateUsers || isBusy}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 disabled:bg-slate-100 focus:border-blue-500 outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="collab-age"
                      className="block text-[12px] font-semibold text-slate-700 mb-1"
                    >
                      Edad
                    </label>
                    <input
                      id="collab-age"
                      name="age"
                      type="text"
                      required
                      disabled={!policy.canUpdateUsers || isBusy}
                      value={age}
                      onChange={(e) => setAge(e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 disabled:bg-slate-100 focus:border-blue-500 outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="collab-gender"
                      className="block text-[12px] font-semibold text-slate-700 mb-1"
                    >
                      Género
                    </label>
                    <select
                      id="collab-gender"
                      name="gender"
                      disabled={!policy.canUpdateUsers || isBusy}
                      value={gender}
                      onChange={(e) => setGender(e.target.value)}
                      className="w-full h-10 px-2 rounded-lg border border-slate-200 bg-white text-[12.5px] text-slate-800 disabled:bg-slate-100 outline-none"
                    >
                      <option value="MALE">Masculino</option>
                      <option value="FEMALE">Femenino</option>
                      <option value="M">M</option>
                      <option value="F">F</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={!policy.canUpdateUsers || isBusy}
                  className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" aria-hidden="true" />
                  <span>Guardar Datos Personales</span>
                </button>
              </div>
            </form>
          )}

          {/* TAB 2: Departamentos Asignados */}
          {activeTab === 'DEPARTMENTS' && (
            <div className="space-y-5">
              {/* Reasignación de Departamento Principal */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <label
                  htmlFor="collab-primary-dept"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                >
                  Departamento o Sub-departamento Principal
                </label>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <select
                    id="collab-primary-dept"
                    name="primaryDepartmentId"
                    value={selectedPrimaryDeptId}
                    disabled={!policy.canUpdateUsers || isBusy}
                    onChange={(e) => setSelectedPrimaryDeptId(Number(e.target.value))}
                    className="flex-1 h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-medium text-slate-800 outline-none"
                  >
                    {allDepartments.map((d) => (
                      <option key={d.departmentId} value={d.departmentId}>
                        DEP-{String(d.departmentId).padStart(2, '0')} — {d.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    disabled={
                      !policy.canUpdateUsers ||
                      isBusy ||
                      selectedPrimaryDeptId === liveCollaborator.departmentId
                    }
                    onClick={() => void handleChangePrimaryDepartment()}
                    className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white text-[12.5px] font-semibold cursor-pointer"
                  >
                    Cambiar Principal
                  </button>
                </div>
              </div>

              {/* Lista de Departamentos Actuales */}
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
                  Unidades Asignadas al Trabajador
                </div>
                <div className="space-y-2">
                  {currentDepartments.map((dept) => (
                    <div
                      key={dept.departmentId}
                      className="rounded-xl border border-slate-200 bg-white px-4 py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5">
                        <Building2
                          className="w-4 h-4 text-blue-600 shrink-0"
                          aria-hidden="true"
                        />
                        <div>
                          <div className="font-semibold text-slate-900">{dept.name}</div>
                          <div className="text-[11px] text-slate-500 font-mono">
                            DEP-{String(dept.departmentId).padStart(2, '0')}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <span
                          className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                            dept.isPrimary
                              ? 'bg-blue-50 border-blue-200 text-blue-700'
                              : 'bg-slate-100 border-slate-200 text-slate-700'
                          }`}
                        >
                          {dept.isPrimary ? 'Principal' : 'Adicional'}
                        </span>

                        {!dept.isPrimary && policy.canUpdateUsers && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleRemoveSecondaryDepartment(dept.departmentId)
                            }
                            title="Retirar unidad adicional"
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Agregar Departamento Adicional */}
              {availableSecondaryDepartments.length > 0 && (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <label
                    htmlFor="collab-secondary-dept"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                  >
                    Vincular Unidad Adicional
                  </label>
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <select
                      id="collab-secondary-dept"
                      name="secondaryDepartmentId"
                      value={
                        selectedSecondaryToAdd ||
                        availableSecondaryDepartments[0]?.departmentId ||
                        0
                      }
                      disabled={!policy.canUpdateUsers || isBusy}
                      onChange={(e) => setSelectedSecondaryToAdd(Number(e.target.value))}
                      className="flex-1 h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-800 outline-none"
                    >
                      {availableSecondaryDepartments.map((d) => (
                        <option key={d.departmentId} value={d.departmentId}>
                          DEP-{String(d.departmentId).padStart(2, '0')} — {d.name}
                        </option>
                      ))}
                    </select>

                    <button
                      type="button"
                      disabled={!policy.canUpdateUsers || isBusy}
                      onClick={() => void handleAddSecondaryDepartment()}
                      className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-4 h-4" aria-hidden="true" />
                      <span>Agregar Unidad</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: Cargo y Estado de Cuenta */}
          {activeTab === 'IAM_SECURITY' && (
            <div className="space-y-5">
              {!policy.canCreateAccounts && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 flex items-start gap-3">
                  <ShieldAlert
                    className="w-5 h-5 text-amber-600 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <div className="text-[12.5px] text-amber-900 space-y-1">
                    <div className="font-bold">Permiso Reservado a Jefatura / Gerencia</div>
                    <p>
                      Su cargo actual (<strong>{policy.businessProfileName}</strong>) está
                      habilitado para actualizar los datos personales y departamentos de los
                      trabajadores, mientras que el cambio de cargo y activación de cuentas
                      corresponde a la Gerencia de Recursos Humanos.
                    </p>
                  </div>
                </div>
              )}

              {/* Selector de Cargo */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <label
                  htmlFor="collab-business-profile"
                  className="block text-[11px] font-bold uppercase tracking-wider text-slate-500"
                >
                  Cargo Institucional Asignado
                </label>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <select
                    id="collab-business-profile"
                    name="businessProfileId"
                    value={
                      selectedBusinessProfile?.businessProfileId ??
                      selectedBusinessProfileId
                    }
                    disabled={!policy.canCreateAccounts || isBusy}
                    onChange={(e) =>
                      setSelectedBusinessProfileId(Number(e.target.value))
                    }
                    className="flex-1 h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-900 disabled:bg-slate-100 outline-none"
                  >
                    {businessProfiles.map((bp) => {
                      const summary = summarizeBusinessProfileAbac(bp);
                      const lvlLabel = CONFIDENTIALITY_META[summary.maxSensitivity].label;
                      return (
                        <option key={bp.businessProfileId} value={bp.businessProfileId}>
                          {bp.businessProfileName} — Nivel: {lvlLabel}
                        </option>
                      );
                    })}
                  </select>

                  <button
                    type="button"
                    disabled={!policy.canCreateAccounts || isBusy}
                    onClick={() => void handleUpdateBusinessProfile()}
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-[12.5px] font-semibold cursor-pointer"
                  >
                    Actualizar Cargo
                  </button>
                </div>

                {selectedBusinessProfile && selectedProfileAbac && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-slate-900 text-[13px] flex items-center gap-1.5">
                        <ShieldCheck
                          className="w-4 h-4 text-blue-600"
                          aria-hidden="true"
                        />
                        <span>{selectedBusinessProfile.businessProfileName}</span>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full border text-[10.5px] font-bold ${
                            CONFIDENTIALITY_META[selectedProfileAbac.maxSensitivity]
                              .badgeClass
                          }`}
                        >
                          Nivel:{' '}
                          {CONFIDENTIALITY_META[selectedProfileAbac.maxSensitivity].label}
                        </span>
                        {selectedProfileAbac.requiresPinReauth && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                            <KeyRound className="w-3 h-3" aria-hidden="true" />
                            <span>Requiere PIN</span>
                          </span>
                        )}
                      </div>
                    </div>

                    <p className="text-[12px] text-slate-600">
                      {selectedBusinessProfile.description}
                    </p>

                    <div className="flex flex-wrap gap-1.5">
                      {selectedProfileAbac.allPermissions.map((perm) => {
                        const info = formatPermissionBadge(perm);
                        return (
                          <span
                            key={perm}
                            className="px-2 py-0.5 rounded bg-slate-50 border border-slate-200 text-[11px] text-slate-700 font-medium"
                          >
                            {info.label}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* Estado de la Cuenta */}
              <div className="rounded-xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="font-bold text-slate-900">
                    Estado de la Cuenta de Usuario (@{liveCollaborator.username})
                  </div>
                  <p className="text-[12px] text-slate-500 mt-0.5">
                    Desactivar la cuenta impide temporalmente que el trabajador inicie
                    sesión en el sistema.
                  </p>
                </div>

                <button
                  type="button"
                  disabled={!policy.canCreateAccounts || isBusy}
                  onClick={() => void handleToggleAccountStatus(!accountActive)}
                  className={`px-4 py-2 rounded-lg text-[12.5px] font-semibold transition-colors shrink-0 cursor-pointer disabled:opacity-50 ${
                    accountActive
                      ? 'bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  {accountActive ? 'Desactivar Cuenta' : 'Activar Cuenta'}
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Pie */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-slate-700 cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
