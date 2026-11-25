import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  KeyRound,
  Link2,
  Lock,
  ShieldCheck,
  UserPlus,
  X,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { ApiError } from '../../../core/api/apiError';
import {
  CONFIDENTIALITY_META,
  formatPermissionBadge,
  summarizeBusinessProfileAbac,
} from '../../../core/auth/policyCatalog';
import {
  organizationQueryKeys,
  useAllBusinessProfiles,
  useAllDepartments,
} from '../hooks/useOrganizationQueries';
import { organizationService } from '../services/organizationService';
import type { AccountOnboardingInvitationResource } from '../types/organization.types';
import { OnboardingLinkResultBanner } from './OnboardingLinkResultBanner';

/**
 * Props del modal {@link CreateCollaboratorModal}.
 */
interface CreateCollaboratorModalProps {
  isOpen: boolean;
  defaultDepartmentId?: number | null;
  onClose: () => void;
  onCreated?: () => void;
}

/**
 * Modal de incorporación rápida de un colaborador mediante enlace temporal de 12 horas.
 *
 * Recopila datos personales (DNI de 8 dígitos, nombres, correo), selecciona el `BusinessProfile`
 * con previsualización de sus permisos ABAC y asigna departamento principal y secundarios.
 * Al enviar invoca `POST /api/v1/accounts/onboarding-invitations` y muestra {@link OnboardingLinkResultBanner}.
 */
export const CreateCollaboratorModal: React.FC<CreateCollaboratorModalProps> = ({
  isOpen,
  defaultDepartmentId,
  onClose,
  onCreated,
}) => {
  const queryClient = useQueryClient();
  const { data: businessProfiles = [] } = useAllBusinessProfiles(isOpen);
  const { data: departments = [] } = useAllDepartments(isOpen);

  const [documentNumber, setDocumentNumber] = useState('');
  const [firstNames, setFirstNames] = useState('');
  const [lastNames, setLastNames] = useState('');
  const [age, setAge] = useState('30');
  const [gender, setGender] = useState<'MALE' | 'FEMALE'>('FEMALE');
  const [email, setEmail] = useState('');
  const [selectedProfileId, setSelectedProfileId] = useState<number>(2);
  const [primaryDeptId, setPrimaryDeptId] = useState<number>(
    defaultDepartmentId || departments[0]?.departmentId || 1
  );
  const [secondaryDeptIds, setSecondaryDeptIds] = useState<number[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdInvitation, setCreatedInvitation] =
    useState<AccountOnboardingInvitationResource | null>(null);

  const effectivePrimaryDeptId = useMemo(() => {
    if (departments.some((d) => d.departmentId === primaryDeptId)) {
      return primaryDeptId;
    }
    if (
      defaultDepartmentId &&
      departments.some((d) => d.departmentId === defaultDepartmentId)
    ) {
      return defaultDepartmentId;
    }
    return departments[0]?.departmentId ?? 1;
  }, [departments, primaryDeptId, defaultDepartmentId]);

  const selectedProfile = useMemo(
    () =>
      businessProfiles.find((p) => p.businessProfileId === selectedProfileId) ||
      businessProfiles[0] ||
      null,
    [businessProfiles, selectedProfileId]
  );

  const profileSummary = useMemo(
    () => (selectedProfile ? summarizeBusinessProfileAbac(selectedProfile) : null),
    [selectedProfile]
  );

  if (!isOpen) return null;

  const toggleSecondaryDepartment = (deptId: number) => {
    setSecondaryDeptIds((prev) =>
      prev.includes(deptId) ? prev.filter((id) => id !== deptId) : [...prev, deptId]
    );
  };

  const handleReset = () => {
    setDocumentNumber('');
    setFirstNames('');
    setLastNames('');
    setAge('30');
    setEmail('');
    setSecondaryDeptIds([]);
    setErrorMsg(null);
    setCreatedInvitation(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedDni = documentNumber.trim();
    if (!/^\d{8}$/.test(trimmedDni)) {
      setErrorMsg('El número de DNI debe contener exactamente 8 dígitos numéricos.');
      return;
    }

    setIsSubmitting(true);
    try {
      const extraDepts = secondaryDeptIds.filter(
        (id) => id !== effectivePrimaryDeptId
      );
      const invitation = await organizationService.createOnboardingInvitation({
        documentNumber: trimmedDni,
        businessProfileId: selectedProfile?.businessProfileId ?? selectedProfileId,
        firstNames: firstNames.trim(),
        lastNames: lastNames.trim(),
        age: age.trim(),
        gender,
        email: email.trim().toLowerCase(),
        departmentId: effectivePrimaryDeptId,
        secondaryDepartmentIds: extraDepts,
      });

      await queryClient.invalidateQueries({ queryKey: organizationQueryKeys.all });
      setCreatedInvitation(invitation);
      onCreated?.();
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMsg(err.userMessage);
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('No se pudo generar el enlace de incorporación del trabajador.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-collab-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[760px] max-h-[92vh] rounded-2xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-slate-200 bg-[#131C2E] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-400/30 text-blue-400 flex items-center justify-center shrink-0">
              <UserPlus className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <span className="text-[10.5px] font-bold uppercase tracking-wider text-blue-400">
                Alta de Personal y Cuenta de Usuario
              </span>
              <h2 id="create-collab-title" className="text-[16px] font-bold text-white">
                Registrar Nuevo Trabajador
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

        {/* Contenido */}
        {createdInvitation ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[12.5px] text-emerald-900 flex items-start gap-2.5">
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>
                Enlace de activación generado para <strong>{createdInvitation.fullName}</strong>{' '}
                (DNI {createdInvitation.documentNumber}). El colaborador deberá definir su usuario
                y contraseña dentro de las próximas 12 horas.
              </span>
            </div>

            <OnboardingLinkResultBanner invitation={createdInvitation} />

            <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={handleReset}
                className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-slate-700 cursor-pointer"
              >
                Generar otro enlace
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12.5px] font-semibold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        ) : (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="flex-1 overflow-y-auto p-6 space-y-5"
        >
          {errorMsg && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] text-rose-800 flex items-start gap-2.5">
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Sección 1: Datos del Trabajador */}
          <div className="space-y-3">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              1. Datos del Trabajador
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
              <div>
                <label className="block text-[12px] font-semibold text-slate-700 mb-1">
                  DNI (8 dígitos) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={8}
                  value={documentNumber}
                  onChange={(e) => setDocumentNumber(e.target.value.replace(/\D/g, ''))}
                  placeholder="71234567"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 font-mono text-[13px] text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-slate-700 mb-1">
                  Nombres *
                </label>
                <input
                  type="text"
                  required
                  value={firstNames}
                  onChange={(e) => setFirstNames(e.target.value)}
                  placeholder="Ej. María Elena"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-slate-700 mb-1">
                  Apellidos *
                </label>
                <input
                  type="text"
                  required
                  value={lastNames}
                  onChange={(e) => setLastNames(e.target.value)}
                  placeholder="Ej. Rojas Huamán"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 focus:border-blue-500 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-[12px] font-semibold text-slate-700 mb-1">
                  Correo Institucional *
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="maria.rojas@chasca.ngo"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-slate-700 mb-1">
                  Edad *
                </label>
                <input
                  type="number"
                  required
                  min={18}
                  max={90}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-slate-700 mb-1">
                  Género *
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as 'MALE' | 'FEMALE')}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-800 focus:border-blue-500 outline-none"
                >
                  <option value="FEMALE">Femenino</option>
                  <option value="MALE">Masculino</option>
                </select>
              </div>
            </div>
          </div>

          {/* Sección 2: Activación por Enlace (12h) */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              2. Credenciales de Acceso (Autogestión 12h)
            </div>
            <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-[12px] text-blue-950 flex items-start gap-2.5">
              <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
              <span>
                Se emitirá un <strong>enlace único con duración de 12 horas</strong> para que
                el empleado elija personalmente su usuario y contraseña antes de usar su DNIe.
              </span>
            </div>
          </div>

          {/* Sección 3: Cargo */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              3. Asignación de Cargo Institucional
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                Cargo *
              </label>
              <select
                value={selectedProfile?.businessProfileId ?? selectedProfileId}
                onChange={(e) => setSelectedProfileId(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-900 focus:border-blue-500 outline-none"
              >
                {businessProfiles.map((bp) => {
                  const abac = summarizeBusinessProfileAbac(bp);
                  const lvlLabel = CONFIDENTIALITY_META[abac.maxSensitivity].label;
                  return (
                    <option key={bp.businessProfileId} value={bp.businessProfileId}>
                      {bp.businessProfileName} — Nivel: {lvlLabel}
                    </option>
                  );
                })}
              </select>
            </div>

            {selectedProfile && profileSummary && (
              <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-blue-600" aria-hidden="true" />
                    <span className="text-[13px] font-bold text-slate-900">
                      Permisos del Cargo: {selectedProfile.businessProfileName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[11px] font-bold ${
                        CONFIDENTIALITY_META[profileSummary.maxSensitivity].badgeClass
                      }`}
                    >
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      <span>
                        Nivel:{' '}
                        {CONFIDENTIALITY_META[profileSummary.maxSensitivity].label}
                      </span>
                    </span>
                    {profileSummary.requiresPinReauth && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10.5px] font-bold">
                        <KeyRound className="w-3 h-3" aria-hidden="true" />
                        <span>Requiere PIN</span>
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-[12px] text-slate-600">
                  {selectedProfile.description}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {profileSummary.allPermissions.map((perm) => {
                    const info = formatPermissionBadge(perm);
                    return (
                      <span
                        key={perm}
                        className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[11px] font-medium text-slate-700"
                      >
                        {info.label}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Sección 4: Departamentos */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              4. Departamento Principal y Unidades Adicionales
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                  Departamento Principal *
                </label>
                <select
                  value={effectivePrimaryDeptId}
                  onChange={(e) => setPrimaryDeptId(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-medium text-slate-800 focus:border-blue-500 outline-none"
                >
                  {departments.map((d) => (
                    <option key={d.departmentId} value={d.departmentId}>
                      DEP-{String(d.departmentId).padStart(2, '0')} — {d.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                  Unidades Adicionales (Opcional)
                </span>
                <div className="max-h-28 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-2 space-y-1">
                  {departments
                    .filter((d) => d.departmentId !== effectivePrimaryDeptId)
                    .map((dept) => {
                      const checked = secondaryDeptIds.includes(dept.departmentId);
                      return (
                        <label
                          key={dept.departmentId}
                          className="flex items-center gap-2 px-2 py-1 rounded hover:bg-white text-[12px] text-slate-700 cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              toggleSecondaryDepartment(dept.departmentId)
                            }
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <Building2
                            className="w-3.5 h-3.5 text-slate-400 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="truncate">{dept.name}</span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>
          </div>

          {/* Botones de acción */}
          <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
            >
              <Link2 className="w-4 h-4" aria-hidden="true" />
              <span>
                {isSubmitting ? 'Generando Enlace (12h)...' : 'Generar Enlace (12h)'}
              </span>
            </button>
          </div>
        </form>
        )}
      </div>
    </div>
  );
};
