import { AlertTriangle, Clock, LogOut, ShieldAlert } from 'lucide-react';
import React, { useState } from 'react';
import type { HardwareStatus } from '../../../core/hardware/killAgent.types';
import type { AuthenticatedSessionResource } from '../types/iam.types';

export type HardwareLockStatus =
  | 'UNLOCKED'
  | 'WAITING_REINSERTION'
  | 'VERIFYING_PIN'
  | 'VERIFYING_BACKEND';

interface HardwareLockOverlayProps {
  session: AuthenticatedSessionResource;
  lockStatus: HardwareLockStatus;
  secondsRemaining: number;
  errorMessage: string | null;
  attemptsRemaining: number | null;
  isConnected: boolean;
  hardwareStatus: HardwareStatus;
  onRetryVerify: () => Promise<void> | void;
  onLogout: () => Promise<void>;
}

/**
 * Superposición de bloqueo preventivo de sesión activa ante extracción física del DNIe.
 * Bloquea y desenfoca toda la interfaz durante la ventana de 60s de reinserción y revalidación.
 */
export const HardwareLockOverlay: React.FC<HardwareLockOverlayProps> = ({
  session,
  lockStatus,
  secondsRemaining,
  errorMessage,
  attemptsRemaining,
  isConnected,
  hardwareStatus,
  onRetryVerify,
  onLogout,
}) => {
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  if (lockStatus === 'UNLOCKED') {
    return null;
  }

  const isUrgent = secondsRemaining <= 15;
  const showRetryPinButton =
    lockStatus === 'WAITING_REINSERTION' &&
    isConnected &&
    hardwareStatus.cardPresent &&
    errorMessage !== null;

  const handleLogoutClick = async () => {
    setIsLoggingOut(true);
    try {
      await onLogout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="hardware-lock-title"
      className="fixed inset-0 z-50 backdrop-blur-md bg-slate-900/60 flex items-center justify-center p-4"
    >
      <div className="w-full max-w-[460px] rounded-2xl bg-white border border-amber-200 border-t-4 border-t-amber-500 shadow-2xl p-6 text-slate-800">
        {/* Encabezado: Banner de Advertencia + Cuenta Regresiva de 60s */}
        <div className="flex items-center justify-between gap-3 mb-4">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold uppercase tracking-wider">
            <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
            Protección Zero Trust
          </span>

          <span
            role="timer"
            aria-live="polite"
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[12px] font-bold tabular-nums ${
              isUrgent
                ? 'bg-rose-50 border-rose-300 text-rose-700'
                : 'bg-amber-50 border-amber-300 text-amber-800'
            }`}
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            Tiempo restante: {secondsRemaining}s
          </span>
        </div>

        {/* Título Principal */}
        <h2
          id="hardware-lock-title"
          className="text-[17px] font-bold text-slate-900 tracking-tight mb-2"
        >
          Advertencia de Seguridad: DNIe Retirado
        </h2>

        {/* Instrucción Clara */}
        <p className="text-[12.5px] leading-relaxed text-slate-600 mb-3">
          Se detectó el retiro de su tarjeta inteligente. Para mantener activa la sesión de{' '}
          <span className="font-semibold text-slate-800">{session.username}</span>, reinserte su
          DNIe (<span className="font-bold text-slate-900">DNI {session.documentNumber}</span>) en
          la lectora antes de que finalice la cuenta regresiva.
        </p>

        {lockStatus === 'WAITING_REINSERTION' && !hardwareStatus.cardPresent && (
          <div className="w-full rounded-lg bg-amber-50/80 border border-amber-200/80 px-3.5 py-2.5 mb-3.5 text-[12px] font-medium leading-relaxed text-amber-950">
            Primero coloque su DNIe en la lectora. Al detectarlo, se abrirá automáticamente el
            panel de ingreso de PIN.
          </div>
        )}

        {lockStatus === 'WAITING_REINSERTION' &&
          hardwareStatus.cardPresent &&
          errorMessage === null && (
            <div
              role="status"
              aria-live="polite"
              className="w-full rounded-lg bg-blue-50/80 border border-blue-200 px-3.5 py-2.5 mb-3.5 text-[12px] font-medium leading-relaxed text-blue-900"
            >
              DNIe detectado en la lectora. Abriendo automáticamente el panel de ingreso de PIN en
              KILLAgent...
            </div>
          )}

        {/* Estado en vivo de Lectora / Tarjeta */}
        <div
          className={`w-full rounded-lg border px-3.5 py-2.5 flex items-center gap-2.5 mb-3.5 text-[11.5px] font-medium ${
            !isConnected
              ? 'bg-rose-50/70 border-rose-200 text-rose-800'
              : hardwareStatus.cardPresent
                ? 'bg-emerald-50/80 border-emerald-200 text-emerald-800'
                : 'bg-amber-50/80 border-amber-200 text-amber-900'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full shrink-0 ${
              !isConnected
                ? 'bg-rose-500'
                : hardwareStatus.cardPresent
                  ? 'bg-emerald-500'
                  : 'bg-amber-500 animate-pulse'
            }`}
            aria-hidden="true"
          />
          <span>
            {!isConnected
              ? 'Agente local KILLAgent desconectado. Verifique que esté ejecutándose.'
              : !hardwareStatus.readerPresent
                ? 'Lectora de tarjetas desconectada. Conecte su lectora USB e inserte su DNIe.'
                : hardwareStatus.cardPresent
                  ? `DNIe detectado en lectora (${hardwareStatus.readerName || 'Lector SmartCard'}).`
                  : 'Esperando reinserción del DNIe en la lectora...'}
          </span>
        </div>

        {/* Mensajes según fase de verificación (sin rueda de carga en frontend) */}
        {lockStatus === 'VERIFYING_PIN' && (
          <div
            role="status"
            aria-live="polite"
            className="w-full rounded-xl bg-blue-50 border border-blue-200 px-3.5 py-3 mb-3.5 text-[12px] font-semibold text-blue-900"
          >
            Ventana de PIN activa en KILLAgent. Ingrese su PIN para desbloquear la sesión.
          </div>
        )}

        {lockStatus === 'VERIFYING_BACKEND' && (
          <div
            role="status"
            aria-live="polite"
            className="w-full rounded-xl bg-indigo-50 border border-indigo-200 px-3.5 py-3 mb-3.5 text-[12px] font-semibold text-indigo-900"
          >
            Validando certificado digital y titularidad del DNIe con el servidor institucional...
          </div>
        )}

        {/* Alerta de Error de Validación o Discrepancia de DNI */}
        {errorMessage && (
          <div
            role="alert"
            className="w-full rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 mb-4 text-[11.5px] text-rose-800"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="font-semibold leading-snug">{errorMessage}</p>
                {typeof attemptsRemaining === 'number' && (
                  <p className="mt-1 font-bold text-rose-900">
                    Intentos de PIN restantes: {attemptsRemaining}
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Botones de Acción: "Cerrar Sesión" siempre disponible; "Reintentar Validación PIN" solo tras fallo con tarjeta dentro */}
        <div className="flex flex-col sm:flex-row gap-2.5 mt-4">
          {showRetryPinButton && (
            <button
              type="button"
              onClick={() => void onRetryVerify()}
              disabled={isLoggingOut}
              className="flex-1 h-[40px] rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-[12.5px] font-semibold transition-colors cursor-pointer shadow-xs"
            >
              Reintentar Validación PIN
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleLogoutClick()}
            disabled={isLoggingOut}
            className={`${
              showRetryPinButton ? '' : 'w-full '
            }h-[40px] px-4 rounded-lg bg-slate-100 hover:bg-slate-200 active:bg-slate-300 disabled:opacity-60 disabled:cursor-not-allowed border border-slate-300 text-slate-700 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer`}
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            {isLoggingOut ? 'Cerrando...' : 'Cerrar Sesión'}
          </button>
        </div>
      </div>
    </div>
  );
};
