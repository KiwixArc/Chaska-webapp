import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError } from '../../../core/api/apiError';
import { AuditFooter } from '../../iam/components/AuditFooter';
import { TopSecurityBar } from '../../iam/components/TopSecurityBar';
import type { AccountResource } from '../../iam/types/iam.types';
import { organizationService } from '../services/organizationService';
import type { AccountOnboardingInvitationResource } from '../types/organization.types';
import { formatInvitationExpiry } from '../utils/onboardingUtils';

const ARCO_CONSENT_VERSION = 'LEY-29733-ARCO-v1.0';

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(remainingMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m ${String(seconds).padStart(2, '0')}s`;
}

/**
 * Página pública (sin sesión previa) accesible mediante el enlace de 12 horas emitido por RR.HH.
 * Permite al nuevo empleado revisar sus datos institucionales y crear su usuario y contraseña.
 */
export const OnboardingCompletionPage: React.FC = () => {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();

  const [invitation, setInvitation] = useState<AccountOnboardingInvitationResource | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [acceptedDataPrivacyConsent, setAcceptedDataPrivacyConsent] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [completedAccount, setCompletedAccount] = useState<AccountResource | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    let active = true;
    const loadInvitation = async () => {
      if (!token) {
        setLoadError('El enlace de activación es inválido o está incompleto.');
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      setLoadError(null);
      try {
        const data = await organizationService.getOnboardingInvitationByToken(token);
        if (!active) return;
        setInvitation(data);
      } catch (err: unknown) {
        if (!active) return;
        if (err instanceof ApiError) {
          setLoadError(err.userMessage);
        } else if (err instanceof Error) {
          setLoadError(err.message);
        } else {
          setLoadError('No se pudo validar el enlace de activación.');
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    void loadInvitation();
    return () => {
      active = false;
    };
  }, [token]);

  const expiresAtMs = useMemo(() => {
    if (!invitation?.expiresAt) return 0;
    const ts = new Date(invitation.expiresAt).getTime();
    return Number.isNaN(ts) ? 0 : ts;
  }, [invitation]);

  const isCountingDown =
    Boolean(invitation?.valid) && !completedAccount && expiresAtMs > nowMs;

  useEffect(() => {
    if (!isCountingDown) {
      return;
    }
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isCountingDown]);

  const remainingMs = Math.max(0, expiresAtMs - nowMs);
  const isLocallyExpired = Boolean(invitation) && expiresAtMs > 0 && remainingMs <= 0;

  const suggestedUsername = useMemo(() => {
    if (!invitation) return 'nombre.apellido';
    const first = invitation.firstNames.trim().split(/\s+/)[0] || '';
    const last = invitation.lastNames.trim().split(/\s+/)[0] || '';
    const raw = `${first}.${last}`
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9.]/g, '');
    return raw || 'nuevo.colaborador';
  }, [invitation]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !invitation) return;
    setSubmitError(null);

    const cleanUsername = username.trim().toLowerCase();
    if (!/^[a-zA-Z0-9._-]{3,64}$/.test(cleanUsername)) {
      setSubmitError(
        'El nombre de usuario debe tener entre 3 y 64 caracteres (solo letras, números, punto, guion o guion bajo).'
      );
      return;
    }
    if (password.length < 8) {
      setSubmitError('La contraseña debe contener al menos 8 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setSubmitError('Las contraseñas ingresadas no coinciden.');
      return;
    }
    if (!acceptedDataPrivacyConsent) {
      setSubmitError(
        'Debe leer y aceptar la Cláusula Informativa de Protección de Datos Personales y Derechos ARCO (Ley N.º 29733) para continuar.'
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const account = await organizationService.completeOnboardingInvitation(token, {
        username: cleanUsername,
        password,
        acceptedDataPrivacyConsent: true,
        consentVersion: ARCO_CONSENT_VERSION,
      });
      setCompletedAccount(account);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setSubmitError(err.userMessage);
      } else if (err instanceof Error) {
        setSubmitError(err.message);
      } else {
        setSubmitError('No se pudo finalizar el registro de su cuenta.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen w-full chaska-modern-bg flex flex-col justify-between text-slate-800 antialiased">
      <TopSecurityBar />

      <main className="flex-1 flex flex-col items-center justify-center px-4 sm:px-6 py-8">
        <div className="w-full max-w-[680px]">
          {isLoading ? (
            <div className="bg-white/95 rounded-2xl border border-slate-200 shadow-lg p-10 text-center space-y-3">
              <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mx-auto" />
              <p className="text-[13px] font-medium text-slate-600">
                Verificando enlace único de activación...
              </p>
            </div>
          ) : loadError || !invitation ? (
            <div className="bg-white/95 rounded-2xl border border-rose-200 shadow-lg p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                <AlertCircle className="w-6 h-6" aria-hidden="true" />
              </div>
              <h1 className="text-[18px] font-bold text-slate-900">
                Enlace de Activación No Disponible
              </h1>
              <p className="text-[13px] text-slate-600 max-w-md mx-auto">
                {loadError || 'El token de activación no existe o ha sido retirado.'}
              </p>
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-semibold"
              >
                Volver al Inicio de Sesión
              </Link>
            </div>
          ) : completedAccount ? (
            <div className="bg-white/95 rounded-2xl border border-emerald-200 shadow-lg p-8 text-center space-y-5">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold uppercase tracking-wider">
                  Cuenta Activada
                </span>
                <h1 className="text-[20px] font-bold text-slate-900">
                  Bienvenido(a), {invitation.fullName}
                </h1>
                <p className="text-[13px] text-slate-600 max-w-md mx-auto">
                  Su usuario institucional{' '}
                  <span className="font-mono font-bold text-slate-900">
                    @{completedAccount.username}
                  </span>{' '}
                  y contraseña han sido creados correctamente.
                </p>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 text-[12.5px] text-slate-600 max-w-md mx-auto">
                Para ingresar a la plataforma, asegúrese de tener conectado su lector y{' '}
                <strong>DNI Electrónico (DNIe 3.0)</strong> en su equipo con KILLAgent activo.
              </div>

              <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-4 py-3 text-[12px] text-emerald-900 max-w-md mx-auto flex items-start gap-2.5 text-left">
                <ShieldCheck
                  className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <span>
                  La aceptación de su consentimiento de privacidad y reconocimiento de derechos
                  ARCO (Ley N.º 29733 · versión{' '}
                  <span className="font-mono font-semibold">{ARCO_CONSENT_VERSION}</span>) quedó
                  registrada con trazabilidad en auditoría.
                </span>
              </div>

              <button
                type="button"
                onClick={() => navigate('/login')}
                className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold inline-flex items-center gap-2 shadow-xs cursor-pointer"
              >
                <KeyRound className="w-4 h-4" aria-hidden="true" />
                <span>Ir a Iniciar Sesión</span>
              </button>
            </div>
          ) : !invitation.valid || isLocallyExpired ? (
            <div className="bg-white/95 rounded-2xl border border-amber-200 shadow-lg p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                <Clock className="w-6 h-6" aria-hidden="true" />
              </div>
              <h1 className="text-[18px] font-bold text-slate-900">
                {invitation.status === 'CONSUMED'
                  ? 'Este Enlace Ya Fue Utilizado'
                  : invitation.status === 'REVOKED'
                    ? 'Enlace Reemplazado por RR.HH.'
                    : 'Enlace Expirado (Vigencia 12 Horas)'}
              </h1>
              <p className="text-[13px] text-slate-600 max-w-md mx-auto">
                {invitation.status === 'CONSUMED'
                  ? `La cuenta asociada a ${invitation.fullName} (DNI ${invitation.documentNumber}) ya fue activada. Puede iniciar sesión con su DNIe.`
                  : invitation.status === 'REVOKED'
                    ? 'Recursos Humanos generó un nuevo enlace de incorporación más reciente. Utilice el enlace actualizado.'
                    : `Este enlace venció el ${formatInvitationExpiry(invitation.expiresAt)} tras cumplir su duración máxima de 12 horas. Solicite un nuevo enlace a Recursos Humanos.`}
              </p>
              <Link
                to="/login"
                className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[13px] font-semibold"
              >
                Ir al Inicio de Sesión
              </Link>
            </div>
          ) : (
            <div className="bg-white/95 backdrop-blur-sm rounded-2xl border border-slate-200/90 border-t-[3px] border-t-blue-600 shadow-xl overflow-hidden">
              {/* Cabecera del Formulario */}
              <div className="px-6 py-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold uppercase tracking-wider mb-1.5">
                    <UserCheck className="w-3 h-3" aria-hidden="true" />
                    <span>Alta de Nuevo Trabajador</span>
                  </div>
                  <h1 className="text-[19px] font-bold text-slate-900 tracking-tight">
                    Complete sus Credenciales de Acceso
                  </h1>
                  <p className="text-[12px] text-slate-500 mt-0.5">
                    Verifique sus datos institucionales cargados por RR.HH. y elija su
                    usuario y contraseña.
                  </p>
                </div>

                <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2 text-left sm:text-right shrink-0">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-amber-800 flex items-center sm:justify-end gap-1">
                    <Clock className="w-3 h-3" aria-hidden="true" />
                    <span>Tiempo Restante (12h)</span>
                  </div>
                  <div className="font-mono text-[14px] font-bold text-amber-950 mt-0.5">
                    {formatCountdown(remainingMs)}
                  </div>
                </div>
              </div>

              {/* Resumen de Datos Registrados por RR.HH. */}
              <div className="px-6 py-4 bg-slate-50/80 border-b border-slate-200/80">
                <div className="text-[10.5px] font-bold uppercase tracking-wider text-slate-400 mb-2.5">
                  Información Verificada por Recursos Humanos
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[12.5px]">
                  <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
                    <div className="text-[10.5px] text-slate-400 font-semibold">
                      Nombre Completo
                    </div>
                    <div className="font-bold text-slate-900 mt-0.5">
                      {invitation.fullName}
                    </div>
                  </div>

                  <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2">
                    <div className="text-[10.5px] text-slate-400 font-semibold">
                      DNI (Vinculado al DNIe 3.0)
                    </div>
                    <div className="font-mono font-bold text-slate-900 mt-0.5">
                      {invitation.documentNumber}
                    </div>
                  </div>

                  <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2 flex items-center gap-2">
                    <Mail className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-[10.5px] text-slate-400 font-semibold">
                        Correo Institucional
                      </div>
                      <div className="font-medium text-slate-800 truncate">
                        {invitation.email}
                      </div>
                    </div>
                  </div>

                  <div className="rounded-lg bg-white border border-slate-200/80 px-3 py-2 flex items-center gap-2">
                    <Building2 className="w-4 h-4 text-blue-500 shrink-0" aria-hidden="true" />
                    <div className="min-w-0">
                      <div className="text-[10.5px] text-slate-400 font-semibold">
                        Cargo y Área
                      </div>
                      <div className="font-semibold text-slate-900 truncate">
                        {invitation.businessProfileName} · {invitation.departmentName}
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Formulario de Creación de Usuario y Contraseña */}
              <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[12.5px] text-rose-800 flex items-start gap-2.5"
                  >
                    <AlertCircle
                      className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <span>{submitError}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="onboarding-username"
                    className="block text-[12px] font-semibold text-slate-700 mb-1"
                  >
                    Elija su Nombre de Usuario *
                  </label>
                  <input
                    id="onboarding-username"
                    type="text"
                    required
                    minLength={3}
                    maxLength={64}
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder={`Ej. ${suggestedUsername}`}
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 font-mono text-[13px] text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    Letras, números, punto (.), guion (-) o guion bajo (_).
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="onboarding-password"
                      className="block text-[12px] font-semibold text-slate-700 mb-1"
                    >
                      Cree su Contraseña *
                    </label>
                    <div className="relative">
                      <input
                        id="onboarding-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Mínimo 8 caracteres"
                        className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-200 text-[13px] text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label="Mostrar u ocultar contraseña"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="onboarding-confirm-password"
                      className="block text-[12px] font-semibold text-slate-700 mb-1"
                    >
                      Confirme su Contraseña *
                    </label>
                    <div className="relative">
                      <input
                        id="onboarding-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        maxLength={128}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Repita su contraseña"
                        className="w-full h-10 pl-3 pr-10 rounded-lg border border-slate-200 text-[13px] text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((prev) => !prev)}
                        aria-label="Mostrar u ocultar confirmación"
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bloque de Cláusula Informativa de Protección de Datos Personales y Derechos ARCO */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <ShieldCheck
                        className="w-4 h-4 text-blue-600 shrink-0"
                        aria-hidden="true"
                      />
                      <h2 className="text-[12.5px] font-bold text-slate-900">
                        Cláusula Informativa de Protección de Datos Personales y Derechos ARCO
                      </h2>
                    </div>
                    <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[10px] font-semibold text-slate-600 shrink-0">
                      Ley N.º 29733 · D.S. N.º 016-2024-JUS
                    </span>
                  </div>

                  <div className="rounded-lg bg-white border border-slate-200/80 p-3 text-[11.5px] text-slate-600 space-y-1.5 leading-relaxed">
                    <p>
                      <strong className="text-slate-800">Finalidad del tratamiento:</strong> Sus
                      datos personales e identidad digital se utilizarán exclusivamente para la
                      gestión documental institucional, control de accesos y auditoría forense, y
                      firma digital con DNIe 3.0 en la plataforma Ch&apos;asca.
                    </p>
                    <p>
                      <strong className="text-slate-800">Conservación:</strong> Los datos y
                      registros de trazabilidad se conservarán durante la vigencia de su vínculo
                      institucional y por los plazos legales de retención archivística aplicables.
                    </p>
                    <p>
                      <strong className="text-slate-800">Destinatarios:</strong> Autoridades
                      competentes, órganos de control institucional y entidades prestadoras de
                      servicios de certificación o sellado de tiempo (PKI/TSA) cuando sea
                      necesario para acreditar la validez de las firmas electrónicas.
                    </p>
                    <p>
                      <strong className="text-slate-800">Canal de derechos ARCO:</strong> Puede
                      ejercer en cualquier momento sus derechos de{' '}
                      <strong>Acceso, Rectificación, Cancelación y Oposición (ARCO)</strong> a
                      través del módulo institucional de privacidad / RR.HH. o mediante solicitud
                      formal dirigida al Oficial de Protección de Datos.
                    </p>
                  </div>

                  <label
                    htmlFor="onboarding-arco-consent"
                    className="flex items-start gap-2.5 cursor-pointer select-none pt-0.5"
                  >
                    <input
                      id="onboarding-arco-consent"
                      type="checkbox"
                      required
                      checked={acceptedDataPrivacyConsent}
                      onChange={(e) => {
                        setAcceptedDataPrivacyConsent(e.target.checked);
                        if (e.target.checked && submitError) {
                          setSubmitError(null);
                        }
                      }}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer shrink-0"
                    />
                    <span className="text-[12px] text-slate-800 font-medium leading-snug">
                      He leído y otorgo mi consentimiento libre, previo, expreso e informado para el
                      tratamiento de mis datos personales y reconozco mis derechos ARCO conforme a
                      la Ley N.º 29733. *
                    </span>
                  </label>
                </div>

                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1.5 text-[11.5px] text-slate-500">
                    <ShieldCheck
                      className="w-4 h-4 text-emerald-600 shrink-0"
                      aria-hidden="true"
                    />
                    <span>Posteriormente iniciará sesión con su DNIe 3.0</span>
                  </div>

                  <button
                    type="submit"
                    disabled={isSubmitting || !acceptedDataPrivacyConsent}
                    className="px-6 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 disabled:cursor-not-allowed text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                  >
                    <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                    <span>
                      {isSubmitting ? 'Activando Cuenta...' : 'Crear Usuario y Activar Cuenta'}
                    </span>
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>

      <AuditFooter />
    </div>
  );
};
