import {
  Building2,
  CheckCircle2,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import React from 'react';
import {
  CONFIDENTIALITY_META,
  formatPermissionBadge,
  ORDERED_CONFIDENTIALITY_LEVELS,
} from './policyCatalog';
import { useAuthorizationPolicy } from './useAuthorizationPolicy';

/**
 * Props del modal {@link AuthorizationPolicyModal}.
 */
interface AuthorizationPolicyModalProps {
  /** Controla si el diálogo modal se encuentra visible. */
  isOpen: boolean;
  /** Callback ejecutado al cerrar el modal mediante botón, backdrop o botón inferior. */
  onClose: () => void;
}

/**
 * Modal de inspección de la Ficha de Autorización del Trabajador ("Permisos de mi Cargo").
 *
 * Consume {@link useAuthorizationPolicy} para mostrar de forma transparente el `BusinessProfile` activo,
 * la escala de confidencialidad habilitada (`PUBLIC`..`RESTRICTED`), las funciones/roles asignados,
 * las capacidades atómicas traducidas al español y el alcance departamental efectivo.
 */
export const AuthorizationPolicyModal: React.FC<AuthorizationPolicyModalProps> = ({
  isOpen,
  onClose,
}) => {
  const policy = useAuthorizationPolicy();

  if (!isOpen) return null;

  const maxMeta = CONFIDENTIALITY_META[policy.maxConfidentialityLevel];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-policy-modal-title"
      className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[720px] max-h-[90vh] rounded-2xl bg-white border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="px-6 py-4 border-b border-slate-200 bg-[#131C2E] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-blue-600/20 border border-blue-400/30 text-blue-400 flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-[10.5px] font-bold uppercase tracking-wider text-blue-400">
                  Ficha de Autorización del Trabajador
                </span>
              </div>
              <h2
                id="auth-policy-modal-title"
                className="text-[16px] font-bold text-white truncate"
              >
                Permisos de mi Cargo
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar resumen de permisos"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Contenido scrollable */}
        <div className="p-6 overflow-y-auto space-y-5 text-[13px]">
          {/* Tarjeta principal del Cargo */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-blue-600" aria-hidden="true" />
                <span>Cargo / Perfil Institucional</span>
              </div>
              <div className="text-[17px] font-bold text-slate-900">
                {policy.businessProfileName}
              </div>
              <p className="text-[12.5px] text-slate-600 leading-relaxed">
                {policy.businessProfileDescription}
              </p>
            </div>

            <div className="flex flex-col sm:items-end gap-2 shrink-0">
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11.5px] font-bold ${maxMeta.badgeClass}`}
              >
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Nivel: {maxMeta.label}</span>
              </span>

              {policy.requiresPinStepUp ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                  <KeyRound className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
                  <span>Requiere PIN con DNIe</span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Consulta Estándar</span>
                </span>
              )}
            </div>
          </div>

          {/* Escala de Niveles de Acceso */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
              Niveles de Documentos Autorizados
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              {ORDERED_CONFIDENTIALITY_LEVELS.map((lvl) => {
                const allowed = policy.canAccessConfidentiality(lvl);
                const needsPin = policy.requiresPinReauthFor(lvl);
                const meta = CONFIDENTIALITY_META[lvl];

                return (
                  <div
                    key={lvl}
                    className={`rounded-xl border p-3 transition-all ${
                      allowed
                        ? 'bg-white border-slate-200 shadow-2xs'
                        : 'bg-slate-100/70 border-slate-200/60 opacity-60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={`px-2 py-0.5 rounded border text-[10.5px] font-bold ${meta.badgeClass}`}
                      >
                        {meta.label}
                      </span>
                      {allowed ? (
                        <CheckCircle2
                          className="w-4 h-4 text-emerald-600 shrink-0"
                          aria-label="Autorizado"
                        />
                      ) : (
                        <ShieldAlert
                          className="w-4 h-4 text-rose-500 shrink-0"
                          aria-label="No autorizado"
                        />
                      )}
                    </div>
                    <div className="mt-2 font-semibold text-[12px] text-slate-800">
                      {allowed ? 'Acceso Habilitado' : 'No Autorizado'}
                    </div>
                    {allowed && needsPin && (
                      <div className="mt-1 text-[10.5px] font-semibold text-amber-700 flex items-center gap-1">
                        <KeyRound className="w-3 h-3 shrink-0" aria-hidden="true" />
                        <span>Requiere PIN</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Funciones y Permisos del Cargo */}
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2.5">
              Funciones Asignadas ({policy.roles.length})
            </div>
            <div className="space-y-3">
              {policy.roles.map((role) => (
                <div
                  key={role.roleId || role.roleName}
                  className="rounded-xl border border-slate-200 bg-white p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="px-2.5 py-0.5 rounded bg-slate-900 text-white text-[11.5px] font-bold">
                      {role.roleName}
                    </span>

                    {role.accessPolicies &&
                      role.accessPolicies.map((pol) => (
                        <span
                          key={pol.policyId}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${
                            CONFIDENTIALITY_META[pol.resourceSensitivity].badgeClass
                          }`}
                        >
                          <span>
                            Nivel: {CONFIDENTIALITY_META[pol.resourceSensitivity].label}
                          </span>
                          {pol.requiresPinReauth && <span>· Requiere PIN</span>}
                        </span>
                      ))}
                  </div>

                  <p className="text-[12px] text-slate-600">{role.description}</p>

                  {/* Permisos del rol */}
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {(role.permissions || []).map((perm) => {
                      const info = formatPermissionBadge(perm);
                      return (
                        <span
                          key={perm}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-slate-50 border border-slate-200 text-[11.5px] text-slate-700"
                        >
                          <CheckCircle2
                            className="w-3 h-3 text-blue-600 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{info.label}</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Alcance Departamental */}
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Building2 className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-[12px] font-bold text-slate-800">
                  Alcance de Departamentos y Unidades
                </div>
                <div className="text-[11.5px] text-slate-600">
                  {policy.unrestrictedDepartmentAccess
                    ? 'Acceso habilitado sobre todas las unidades de la institución.'
                    : `Acceso habilitado en ${policy.assignedDepartmentIds.length} unidad(es) asignada(s) y sus sub-departamentos.`}
                </div>
              </div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-[11px] font-bold text-slate-700 shrink-0">
              {policy.unrestrictedDepartmentAccess ? 'Institucional' : 'Por Departamento'}
            </span>
          </div>
        </div>

        {/* Pie */}
        <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <span className="text-[11.5px] text-slate-500">
            Permisos verificados para su sesión activa
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[12.5px] font-semibold cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
