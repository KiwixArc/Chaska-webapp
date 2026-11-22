import React from 'react';
import type { HardwareStatus } from '../../../core/hardware/killAgent.types';
import type { LoginStepStatus } from '../hooks/useZeroTrustLogin';
import type { ChallengeResource } from '../types/iam.types';
import { DnieReaderIllustration } from './DnieReaderIllustration';

interface LoginDnieCardProps {
  stepStatus: LoginStepStatus;
  isConnected: boolean;
  hardwareStatus: HardwareStatus;
  isCheckingHardware: boolean;
  activeChallenge: ChallengeResource | null;
  errorMessage: string | null;
  attemptsRemaining: number | null;
  onRetry: () => Promise<void> | void;
}

/**
 * Paso 2: Autenticación Criptográfica DNIe 3.0.
 */
export const LoginDnieCard: React.FC<LoginDnieCardProps> = ({
  stepStatus,
  isConnected,
  hardwareStatus,
  isCheckingHardware,
  activeChallenge,
  errorMessage,
  attemptsRemaining,
  onRetry,
}) => {
  const isScanning =
    isCheckingHardware ||
    stepStatus === 'WAITING_DNIE_SIGNATURE' ||
    stepStatus === 'VERIFYING_CRYPTOGRAM' ||
    !hardwareStatus.cardPresent;

  // Texto dinámico según el estado real
  const renderScannerStatusText = () => {
    if (!isConnected) {
      return (
        <>
          Esperando conexión con el
          <br />
          agente local KILLAgent...
        </>
      );
    }
    if (stepStatus === 'VERIFYING_CRYPTOGRAM') {
      return (
        <>
          Validando firma y certificado digital
          <br />
          en RENIEC...
        </>
      );
    }
    if (stepStatus === 'WAITING_DNIE_SIGNATURE' && hardwareStatus.cardPresent) {
      return (
        <>
          Ingrese su PIN en la ventana segura
          <br />
          de KILLAgent...
        </>
      );
    }
    if (stepStatus === 'WAITING_DNIE_SIGNATURE') {
      return (
        <>
          Siga las instrucciones en KILLAgent
          <br />
          para conectar e insertar su DNIe...
        </>
      );
    }
    if (hardwareStatus.cardPresent) {
      return (
        <>
          Lectora y chip {hardwareStatus.cardType === 'DNIE_2_0' ? 'DNIe 2.0' : 'DNIe 3.0'}
          <br />
          listos para validar
        </>
      );
    }
    if (hardwareStatus.readerPresent) {
      return <>Lectora conectada — inserte su DNIe cuando se solicite</>;
    }
    return <>Lectora no conectada — podrá conectarla al iniciar</>;
  };

  const readerDisplayName = `${hardwareStatus.readerName || 'Lector SmartCard'}${
    hardwareStatus.isMock ? ' (Sandbox)' : ''
  }`;

  const isRetryDisabled =
    isCheckingHardware ||
    stepStatus === 'WAITING_DNIE_SIGNATURE' ||
    stepStatus === 'VERIFYING_CRYPTOGRAM';

  return (
    <div className="w-full max-w-[364px] flex flex-col">
      {/* Encabezado Superior de Columna Paso 2 */}
      <div className="flex items-center gap-2 mb-2.5 px-0.5">
        <span className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
          2
        </span>
        <div className="text-[10px] leading-[1.25] font-bold uppercase tracking-wider text-blue-600">
          <div>PASO</div>
          <div>2</div>
        </div>
      </div>

      {/* Tarjeta Principal Paso 2 */}
      <div className="bg-white/95 backdrop-blur-sm rounded-xl border border-slate-200/80 border-t-[3px] border-t-indigo-600 shadow-[0_10px_25px_-5px_rgba(15,23,42,0.06),0_8px_10px_-6px_rgba(15,23,42,0.04)] px-6 pt-6 pb-6 flex flex-col items-center transition-all hover:shadow-[0_14px_30px_-5px_rgba(15,23,42,0.08)]">
        {/* Badge Píldora: PASO 2 DE 2 */}
        <span className="inline-flex items-center justify-center px-3 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-600 text-[9px] font-bold uppercase tracking-wider mb-2.5">
          PASO 2 DE 2
        </span>

        {/* Título de la Tarjeta */}
        <h2 className="text-[14px] font-bold text-slate-800 text-center mb-4 tracking-[-0.01em]">
          Autenticación Criptográfica DNIe 3.0
        </h2>

        {/* Recuadro Interior de Lectora */}
        <div className="w-full bg-slate-50/80 border border-slate-200/70 rounded-xl pt-4 pb-3.5 px-4 flex flex-col items-center mb-3.5">
          <div className="mb-2.5">
            <DnieReaderIllustration
              isScanning={isScanning}
              isCardPresent={hardwareStatus.cardPresent}
            />
          </div>

          <div className="flex items-center justify-center gap-2.5">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                !isConnected
                  ? 'bg-amber-500 animate-pulse'
                  : isScanning
                  ? 'bg-blue-600 animate-pulse'
                  : 'bg-emerald-500'
              }`}
              aria-hidden="true"
            />
            <p className="text-[11px] leading-[1.3] font-medium text-slate-700 text-center">
              {renderScannerStatusText()}
            </p>
          </div>
        </div>

        {/* Instrucción Principal */}
        <p className="text-[11.5px] leading-[1.38] font-semibold text-slate-700 text-center mb-3.5 px-1">
          Por favor, inserte su DNIe 3.0 en la lectora cuando se lo pidan
        </p>

        {/* Alerta de Error Criptográfico o de API */}
        {errorMessage && (
          <div
            role="alert"
            className="w-full mb-3 rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-700 text-center"
          >
            <p className="font-medium">{errorMessage}</p>
            {typeof attemptsRemaining === 'number' && (
              <p className="mt-0.5 font-bold">
                Intentos de PIN restantes: {attemptsRemaining}
              </p>
            )}
          </div>
        )}

        {/* Panel Emparejado de Estado Local: 1) Agente Local, 2) Lector de Tarjetas */}
        <div className="w-full flex flex-col gap-2 mb-3">
          {/* 1. Estado Dinámico de KILLAgent */}
          <div
            className={`w-full rounded-lg py-2 px-3.5 flex items-center justify-between gap-2 transition-colors ${
              isConnected
                ? 'bg-emerald-50/70 border border-emerald-200/80 text-emerald-800'
                : 'bg-amber-50/70 border border-amber-200/80 text-amber-800'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isConnected
                    ? 'bg-emerald-500 shadow-xs shadow-emerald-500/50'
                    : isCheckingHardware
                    ? 'bg-amber-500 animate-ping'
                    : 'bg-amber-500'
                }`}
                aria-hidden="true"
              />
              <span className="text-[11px] font-medium truncate">
                {isConnected
                  ? 'Agente Local Detectado'
                  : isCheckingHardware
                  ? 'Conectando con Agente Local...'
                  : 'Agente Local No Detectado'}
              </span>
            </div>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[9.5px] font-bold tracking-wide shrink-0 ${
                isConnected
                  ? 'bg-emerald-100/90 border border-emerald-300/80 text-emerald-800'
                  : 'bg-amber-100 border border-amber-300 text-amber-900'
              }`}
            >
              {isConnected ? 'Conectado' : isCheckingHardware ? 'Conectando' : 'Desconectado'}
            </span>
          </div>

          {/* 2. Estado en Tiempo Real del Lector de Tarjetas SmartCard */}
          <div
            aria-live="polite"
            className={`w-full rounded-lg py-2 px-3.5 flex flex-col gap-1 transition-colors ${
              !isConnected
                ? 'bg-slate-50/90 border border-slate-200/90 text-slate-600'
                : hardwareStatus.readerPresent
                ? 'bg-emerald-50/70 border border-emerald-200/80 text-emerald-800'
                : 'bg-amber-50/75 border border-amber-200/90 text-amber-900'
            }`}
          >
            {!isConnected ? (
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-2 h-2 rounded-full shrink-0 bg-amber-400" aria-hidden="true" />
                <span className="text-[11px] font-medium truncate">
                  Lector: Esperando agente local
                </span>
              </div>
            ) : hardwareStatus.readerPresent ? (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0 bg-emerald-500 shadow-xs shadow-emerald-500/50"
                      aria-hidden="true"
                    />
                    <span className="text-[11px] font-semibold truncate">Lector de Tarjetas</span>
                  </div>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-100/90 border border-emerald-300/80 text-emerald-800 text-[9.5px] font-bold tracking-wide shrink-0">
                    Lector Conectado
                  </span>
                </div>
                <p
                  className="text-[10.5px] text-emerald-700/90 font-medium pl-4 truncate"
                  title={readerDisplayName}
                >
                  {readerDisplayName}
                </p>
              </>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="w-2 h-2 rounded-full shrink-0 bg-amber-500"
                      aria-hidden="true"
                    />
                    <span className="text-[11px] font-semibold truncate">Lector de Tarjetas</span>
                  </div>
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[9.5px] font-bold tracking-wide shrink-0">
                    Lector No Detectado
                  </span>
                </div>
                <p className="text-[10.5px] text-amber-800/90 font-medium pl-4">
                  Conecte su lectora USB
                </p>
              </>
            )}
          </div>
        </div>

        {/* Botón Secundario: Reintentar */}
        <button
          type="button"
          onClick={() => void onRetry()}
          disabled={isRetryDisabled}
          className="w-full h-[38px] rounded-lg bg-slate-50 hover:bg-slate-100 active:bg-slate-200/70 disabled:opacity-60 disabled:cursor-not-allowed border border-slate-300 text-slate-700 text-[11.5px] font-semibold flex items-center justify-center transition-all cursor-pointer shadow-2xs"
        >
          {activeChallenge ? 'Reintentar Verificación DNIe' : 'Reintentar Conexión'}
        </button>
      </div>
    </div>
  );
};
