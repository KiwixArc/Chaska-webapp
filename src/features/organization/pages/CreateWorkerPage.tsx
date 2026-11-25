import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  ArrowLeft,
  Building2,
  CheckCircle2,
  Clock,
  Info,
  KeyRound,
  Link2,
  Lock,
  ShieldCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError } from '../../../core/api/apiError';
import {
  CONFIDENTIALITY_META,
  formatPermissionBadge,
  summarizeBusinessProfileAbac,
} from '../../../core/auth/policyCatalog';
import type { BusinessProfileResource } from '../../iam/types/iam.types';
import { OnboardingLinkResultBanner } from '../components/OnboardingLinkResultBanner';
import {
  organizationQueryKeys,
  useAllBusinessProfiles,
  useAllDepartments,
  useMyDepartments,
} from '../hooks/useOrganizationQueries';
import { organizationService } from '../services/organizationService';
import type {
  AccountOnboardingInvitationResource,
  DepartmentResource,
} from '../types/organization.types';

function resolveEligibleDepartmentsForProfile(
  profile: BusinessProfileResource | null,
  departments: DepartmentResource[]
): {
  boundRoot: DepartmentResource | null;
  eligible: DepartmentResource[];
} {
  let boundRoot: DepartmentResource | null = null;
  if (profile) {
    if (profile.departmentId) {
      boundRoot =
        departments.find((d) => d.departmentId === profile.departmentId) || null;
    } else if (profile.departmentName) {
      const targetName = profile.departmentName.toLowerCase();
      boundRoot =
        departments.find((d) => d.name.toLowerCase().includes(targetName)) || null;
    }
  }

  if (!boundRoot) {
    return { boundRoot: null, eligible: departments };
  }

  const allowedIds = new Set<number>([boundRoot.departmentId]);
  for (const sub of boundRoot.subDepartments || []) {
    allowedIds.add(sub.departmentId);
  }
  const filtered = departments.filter(
    (d) =>
      allowedIds.has(d.departmentId) ||
      d.parentDepartmentId === boundRoot.departmentId
  );
  return {
    boundRoot,
    eligible: filtered.length > 0 ? filtered : departments,
  };
}

/**
 * Página dedicada de alta de nuevo trabajador (`/personal/nuevo`) para RR.HH. y Administración.
 *
 * Permite registrar identidad (DNI de 8 dígitos), datos personales, seleccionar un Cargo (`BusinessProfile`)
 * con inspección en vivo de sus capacidades ABAC, filtrar automáticamente los departamentos elegibles
 * según la vinculación del cargo y generar la invitación temporal de 12 horas (`/registro/:token`).
 */
export const CreateWorkerPage: React.FC = () => {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialDeptParam = searchParams.get('departmentId')
    ? Number(searchParams.get('departmentId'))
    : null;

  const { data: businessProfiles = [] } = useAllBusinessProfiles(true);
  const { data: allDepartments = [] } = useAllDepartments(true);
  const { data: myDepartments = [] } = useMyDepartments();

  const departments: DepartmentResource[] = useMemo(
    () => (allDepartments.length > 0 ? allDepartments : myDepartments),
    [allDepartments, myDepartments]
  );

  const [documentNumber, setDocumentNumber] = useState('');
  const [firstNames, setFirstNames] = useState('');
  const [lastNames, setLastNames] = useState('');
  const [email, setEmail] = useState('');
  const [age, setAge] = useState('30');
  const [gender, setGender] = useState<'FEMALE' | 'MALE'>('FEMALE');

  const [selectedProfileId, setSelectedProfileId] = useState<number>(2);
  const [manualDeptId, setManualDeptId] = useState<number | null>(initialDeptParam);
  const [secondaryDeptIds, setSecondaryDeptIds] = useState<number[]>([]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [createdInvitation, setCreatedInvitation] =
    useState<AccountOnboardingInvitationResource | null>(null);

  const selectedProfile = useMemo(
    () =>
      businessProfiles.find((bp) => bp.businessProfileId === selectedProfileId) ||
      businessProfiles[0] ||
      null,
    [businessProfiles, selectedProfileId]
  );

  const profileSummary = useMemo(
    () => (selectedProfile ? summarizeBusinessProfileAbac(selectedProfile) : null),
    [selectedProfile]
  );

  // Resolver si el cargo está vinculado a un departamento específico y sus unidades elegibles
  const { boundRoot: boundRootDepartment, eligible: eligiblePrimaryDepartments } =
    useMemo(
      () => resolveEligibleDepartmentsForProfile(selectedProfile, departments),
      [selectedProfile, departments]
    );

  const effectivePrimaryDeptId = useMemo<number>(() => {
    if (
      manualDeptId &&
      eligiblePrimaryDepartments.some((d) => d.departmentId === manualDeptId)
    ) {
      return manualDeptId;
    }
    if (boundRootDepartment) {
      return boundRootDepartment.departmentId;
    }
    if (
      initialDeptParam &&
      eligiblePrimaryDepartments.some((d) => d.departmentId === initialDeptParam)
    ) {
      return initialDeptParam;
    }
    return eligiblePrimaryDepartments[0]?.departmentId ?? departments[0]?.departmentId ?? 2;
  }, [
    manualDeptId,
    eligiblePrimaryDepartments,
    boundRootDepartment,
    initialDeptParam,
    departments,
  ]);

  const handleProfileChange = (nextProfileId: number) => {
    setSelectedProfileId(nextProfileId);
    if (manualDeptId !== null) {
      const nextProfile =
        businessProfiles.find((bp) => bp.businessProfileId === nextProfileId) || null;
      const { eligible } = resolveEligibleDepartmentsForProfile(
        nextProfile,
        departments
      );
      if (!eligible.some((d) => d.departmentId === manualDeptId)) {
        setManualDeptId(null);
      }
    }
  };

  const toggleSecondaryDepartment = (deptId: number) => {
    setSecondaryDeptIds((prev) =>
      prev.includes(deptId) ? prev.filter((id) => id !== deptId) : [...prev, deptId]
    );
  };

  const handleResetForm = () => {
    setDocumentNumber('');
    setFirstNames('');
    setLastNames('');
    setEmail('');
    setAge('30');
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
    <div className="space-y-6">
      {/* Cabecera de Página */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <Link
            to="/personal"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-blue-600 hover:text-blue-700 mb-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Volver a Gestión de Trabajadores</span>
          </Link>
          <h1 className="text-[24px] sm:text-[26px] font-bold text-slate-900 tracking-tight">
            Registrar Nuevo Trabajador
          </h1>
          <p className="text-[13.5px] text-slate-500 mt-0.5">
            Complete los datos institucionales y el cargo del trabajador para generar un
            enlace único de activación válido por 12 horas.
          </p>
        </div>
      </div>

      {createdInvitation ? (
        <div className="bg-white rounded-2xl border border-emerald-200 p-8 shadow-2xs max-w-2xl mx-auto text-center space-y-5">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
          </div>

          <div className="space-y-1.5">
            <h2 className="text-[19px] font-bold text-slate-900">
              Enlace de Incorporación Generado (12h)
            </h2>
            <p className="text-[13.5px] text-slate-600">
              Se registró la ficha previa de <strong>{createdInvitation.fullName}</strong>{' '}
              (DNI {createdInvitation.documentNumber}). El trabajador deberá abrir el enlace
              para definir personalmente su usuario y contraseña.
            </p>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left text-[12.5px]">
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                Cargo Asignado
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {createdInvitation.businessProfileName}
              </div>
            </div>
            <div>
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                Departamento Principal
              </div>
              <div className="font-semibold text-slate-900 mt-0.5">
                {createdInvitation.departmentName}
              </div>
            </div>
          </div>

          <OnboardingLinkResultBanner invitation={createdInvitation} />

          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => navigate('/personal')}
              className="px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <Users className="w-4 h-4" aria-hidden="true" />
              <span>Ver gestión de trabajadores</span>
            </button>

            <button
              type="button"
              onClick={handleResetForm}
              className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[13px] font-semibold inline-flex items-center gap-2 cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-blue-600" aria-hidden="true" />
              <span>Generar otro enlace</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
          {/* Columna Izquierda/Principal: Formulario de Registro */}
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="lg:col-span-2 bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-6 space-y-6"
          >
            {errorMsg && (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-800 flex items-start gap-2.5">
                <AlertCircle
                  className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>{errorMsg}</span>
              </div>
            )}

            {/* 1. Datos del Trabajador */}
            <div className="space-y-4">
              <div className="border-b border-slate-100 pb-2">
                <h2 className="text-[14.5px] font-bold text-slate-900">
                  1. Datos del Trabajador
                </h2>
                <p className="text-[12px] text-slate-500">
                  Información personal e identificación del trabajador.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label
                    htmlFor="worker-dni"
                    className="block text-[12px] font-semibold text-slate-700 mb-1"
                  >
                    DNI (8 dígitos) *
                  </label>
                  <input
                    id="worker-dni"
                    name="documentNumber"
                    type="text"
                    required
                    maxLength={8}
                    value={documentNumber}
                    onChange={(e) =>
                      setDocumentNumber(e.target.value.replace(/\D/g, ''))
                    }
                    placeholder="71234567"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 font-mono text-[13px] text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="worker-first-names"
                    className="block text-[12px] font-semibold text-slate-700 mb-1"
                  >
                    Nombres *
                  </label>
                  <input
                    id="worker-first-names"
                    name="firstNames"
                    type="text"
                    required
                    value={firstNames}
                    onChange={(e) => setFirstNames(e.target.value)}
                    placeholder="Ej. María Elena"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 focus:border-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="worker-last-names"
                    className="block text-[12px] font-semibold text-slate-700 mb-1"
                  >
                    Apellidos *
                  </label>
                  <input
                    id="worker-last-names"
                    name="lastNames"
                    type="text"
                    required
                    value={lastNames}
                    onChange={(e) => setLastNames(e.target.value)}
                    placeholder="Ej. Rojas Huamán"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 focus:border-blue-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="worker-email"
                    className="block text-[12px] font-semibold text-slate-700 mb-1"
                  >
                    Correo Electrónico Institucional *
                  </label>
                  <input
                    id="worker-email"
                    name="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="maria.rojas@chasca.ngo"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 focus:border-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="worker-age"
                    className="block text-[12px] font-semibold text-slate-700 mb-1"
                  >
                    Edad *
                  </label>
                  <input
                    id="worker-age"
                    name="age"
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
                  <label
                    htmlFor="worker-gender"
                    className="block text-[12px] font-semibold text-slate-700 mb-1"
                  >
                    Género *
                  </label>
                  <select
                    id="worker-gender"
                    name="gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value as 'FEMALE' | 'MALE')}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] text-slate-800 focus:border-blue-500 outline-none"
                  >
                    <option value="FEMALE">Femenino</option>
                    <option value="MALE">Masculino</option>
                  </select>
                </div>
              </div>
            </div>

            {/* 2. Enlace de Autogestión de Credenciales (12h) */}
            <div className="space-y-3 pt-2">
              <div className="border-b border-slate-100 pb-2">
                <h2 className="text-[14.5px] font-bold text-slate-900">
                  2. Credenciales mediante Enlace Único (12 Horas)
                </h2>
                <p className="text-[12px] text-slate-500">
                  Por seguridad, Recursos Humanos no asigna el usuario ni la contraseña.
                </p>
              </div>

              <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-3 text-[12.5px] text-blue-950 flex items-start gap-3">
                <Clock className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  Al guardar, el sistema generará un <strong>enlace único válido por 12 horas</strong>{' '}
                  para que el trabajador ingrese y elija personalmente su usuario y contraseña antes
                  de autenticarse con su DNIe 3.0.
                </span>
              </div>
            </div>

            {/* 3. Cargo y Ubicación Organizacional */}
            <div className="space-y-4 pt-2">
              <div className="border-b border-slate-100 pb-2">
                <h2 className="text-[14.5px] font-bold text-slate-900">
                  3. Cargo y Ubicación Organizacional
                </h2>
                <p className="text-[12px] text-slate-500">
                  Seleccione el cargo del trabajador y el departamento o sub-departamento
                  donde prestará servicios.
                </p>
              </div>

              <div>
                <label
                  htmlFor="worker-business-profile"
                  className="block text-[12px] font-semibold text-slate-700 mb-1.5"
                >
                  Cargo Institucional *
                </label>
                <select
                  id="worker-business-profile"
                  name="businessProfileId"
                  value={selectedProfile?.businessProfileId ?? selectedProfileId}
                  onChange={(e) => handleProfileChange(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-semibold text-slate-900 focus:border-blue-500 outline-none"
                >
                  {businessProfiles.map((bp) => {
                    const summary = summarizeBusinessProfileAbac(bp);
                    const lvlLabel = CONFIDENTIALITY_META[summary.maxSensitivity].label;
                    return (
                      <option key={bp.businessProfileId} value={bp.businessProfileId}>
                        {bp.businessProfileName} — Nivel: {lvlLabel}
                        {bp.departmentName ? ` (${bp.departmentName})` : ' (Cualquier área)'}
                      </option>
                    );
                  })}
                </select>
              </div>

              {boundRootDepartment ? (
                <div className="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-[12px] text-blue-900 flex items-center gap-2">
                  <Info className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
                  <span>
                    Este cargo pertenece al área de{' '}
                    <strong>{boundRootDepartment.name}</strong>. Puede asignarlo al
                    departamento principal o a cualquiera de sus sub-departamentos.
                  </span>
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-[12px] text-slate-600 flex items-center gap-2">
                  <Info className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
                  <span>
                    Este cargo es transversal y puede asignarse a cualquier departamento o
                    sub-departamento de la institución.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="worker-primary-department"
                    className="block text-[12px] font-semibold text-slate-700 mb-1.5"
                  >
                    Departamento o Sub-departamento Principal *
                  </label>
                  <select
                    id="worker-primary-department"
                    name="departmentId"
                    value={effectivePrimaryDeptId}
                    onChange={(e) => setManualDeptId(Number(e.target.value))}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 bg-white text-[13px] font-medium text-slate-800 focus:border-blue-500 outline-none"
                  >
                    {eligiblePrimaryDepartments.map((d) => (
                      <option key={d.departmentId} value={d.departmentId}>
                        {d.parentDepartmentName
                          ? `${d.name} (Sub-unidad de ${d.parentDepartmentName})`
                          : d.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <span className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                    Unidades Adicionales (Opcional)
                  </span>
                  <div className="max-h-32 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50/60 p-2 space-y-1">
                    {departments
                      .filter((d) => d.departmentId !== effectivePrimaryDeptId)
                      .map((dept) => {
                        const checked = secondaryDeptIds.includes(dept.departmentId);
                        const checkboxId = `worker-sec-dept-${dept.departmentId}`;
                        return (
                          <label
                            key={dept.departmentId}
                            htmlFor={checkboxId}
                            className="flex items-center gap-2 px-2 py-1 rounded hover:bg-white text-[12px] text-slate-700 cursor-pointer"
                          >
                            <input
                              id={checkboxId}
                              name="secondaryDepartmentIds"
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

            <div className="pt-4 border-t border-slate-200 flex items-center justify-end gap-3">
              <Link
                to="/personal"
                className="px-4 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-slate-700"
              >
                Cancelar
              </Link>
              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center gap-2 shadow-xs transition-colors cursor-pointer"
              >
                <Link2 className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isSubmitting
                    ? 'Generando Enlace (12h)...'
                    : 'Generar Enlace de Activación (12h)'}
                </span>
              </button>
            </div>
          </form>

          {/* Columna Derecha: Resumen del Cargo Seleccionado */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-5 space-y-4 sticky top-22">
            <div className="flex items-center gap-2.5 pb-3 border-b border-slate-100">
              <span className="w-9 h-9 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" aria-hidden="true" />
              </span>
              <div>
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400">
                  Resumen del Cargo Seleccionado
                </div>
                <h3 className="text-[15px] font-bold text-slate-900">
                  {selectedProfile?.businessProfileName || 'Cargo Institucional'}
                </h3>
              </div>
            </div>

            {selectedProfile && profileSummary && (
              <>
                <p className="text-[12.5px] text-slate-600 leading-relaxed">
                  {selectedProfile.description}
                </p>

                <div className="space-y-2.5 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-[12px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-medium">Área Asociada:</span>
                    <span className="font-semibold text-slate-900">
                      {boundRootDepartment?.name ||
                        selectedProfile.departmentName ||
                        'Transversal a cualquier área'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-medium">
                      Nivel Máximo de Documentos:
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-bold ${
                        CONFIDENTIALITY_META[profileSummary.maxSensitivity].badgeClass
                      }`}
                    >
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      <span>
                        {CONFIDENTIALITY_META[profileSummary.maxSensitivity].label}
                      </span>
                    </span>
                  </div>

                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500 font-medium">Uso de PIN DNIe:</span>
                    <span className="font-semibold text-slate-800 inline-flex items-center gap-1">
                      {profileSummary.requiresPinReauth ? (
                        <>
                          <KeyRound
                            className="w-3.5 h-3.5 text-amber-600"
                            aria-hidden="true"
                          />
                          <span>Requiere PIN para firmar/operar</span>
                        </>
                      ) : (
                        <span>Solo al iniciar sesión</span>
                      )}
                    </span>
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Acciones Habilitadas para este Cargo
                  </div>
                  <div className="space-y-1.5">
                    {profileSummary.allPermissions.map((perm) => {
                      const info = formatPermissionBadge(perm);
                      return (
                        <div
                          key={perm}
                          className="flex items-center gap-2 px-3 py-2 rounded-lg bg-slate-50 border border-slate-200/70 text-[12px] text-slate-700"
                        >
                          <CheckCircle2
                            className="w-3.5 h-3.5 text-emerald-600 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{info.label}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
