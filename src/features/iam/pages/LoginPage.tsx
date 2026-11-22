import { ShieldCheck } from 'lucide-react';
import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../../core/auth/AuthProvider';
import { AuditFooter } from '../components/AuditFooter';
import { LoginCredentialsCard } from '../components/LoginCredentialsCard';
import { LoginDnieCard } from '../components/LoginDnieCard';
import { TopSecurityBar } from '../components/TopSecurityBar';
import { useZeroTrustLogin } from '../hooks/useZeroTrustLogin';

/**
 * Pantalla Principal de Inicio de Sesión Zero Trust (2 Fases: Credenciales + DNIe 3.0 PKCS#11).
 */
export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const { isAuthenticated, securityAlert, dismissSecurityAlert } = useAuth();

  const {
    stepStatus,
    isWaitingForPinModal,
    activeChallenge,
    credentialsErrorMessage,
    errorMessage,
    attemptsRemaining,
    isSubmittingPhase1,
    isConnected,
    hardwareStatus,
    isCheckingHardware,
    submitCredentialsPhase1,
    retryHardwareOrSign,
  } = useZeroTrustLogin();

  useEffect(() => {
    if (isAuthenticated) {
      navigate('/dashboard', { replace: true });
    }
  }, [isAuthenticated, navigate]);

  const isOverlayOpen = isWaitingForPinModal || stepStatus === 'WAITING_DNIE_SIGNATURE';

  return (
    <div className="min-h-screen w-full chaska-modern-bg flex flex-col justify-between text-slate-800 antialiased relative">
      {/* Barra Superior de Seguridad */}
      <TopSecurityBar />

      {/* Contenedor Principal Centrado */}
      <main
        aria-hidden={isOverlayOpen || undefined}
        className={`flex-1 flex flex-col items-center justify-center px-4 sm:px-8 py-8 relative z-10 ${
          isOverlayOpen ? 'pointer-events-none select-none' : ''
        }`}
      >
        {/* Alerta de Seguridad Global */}
        {securityAlert && (
          <div
            role="alert"
            className="w-full max-w-[792px] mb-5 rounded-lg bg-amber-50 border border-amber-300 px-4 py-2.5 flex items-center justify-between text-[12px] text-amber-900 shadow-xs"
          >
            <span>{securityAlert}</span>
            <button
              type="button"
              onClick={dismissSecurityAlert}
              className="ml-4 text-[11px] font-bold text-amber-800 hover:underline cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Título Central */}
        <div className="text-center mb-6">
          <h1 className="text-[20px] font-bold text-slate-900 tracking-tight">
            Inicio de Sesión
          </h1>
          <p className="text-[12px] text-slate-500 mt-0.5">
            Autenticación de dos factores con DNI Electrónico 3.0
          </p>
        </div>

        {/* Grilla de 2 Fases (Paso 1: Formulario Base | Paso 2: Autenticación Criptográfica DNIe 3.0) */}
        <div className="w-full max-w-[820px] flex flex-col md:flex-row items-center md:items-start justify-center gap-8 lg:gap-12">
          <LoginCredentialsCard
            onSubmit={submitCredentialsPhase1}
            isSubmitting={isSubmittingPhase1}
            isChallengeIssued={Boolean(activeChallenge)}
            errorMessage={credentialsErrorMessage}
          />

          <LoginDnieCard
            stepStatus={stepStatus}
            isConnected={isConnected}
            hardwareStatus={hardwareStatus}
            isCheckingHardware={isCheckingHardware}
            activeChallenge={activeChallenge}
            errorMessage={errorMessage}
            attemptsRemaining={attemptsRemaining}
            onRetry={retryHardwareOrSign}
          />
        </div>
      </main>

      {/* Pie de Página */}
      <AuditFooter />

      {/* Superposición de Bloqueo Total mientras la ventana de PIN en KILLAgent está activa */}
      {isOverlayOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-pin-overlay-title"
          className="fixed inset-0 z-50 backdrop-blur-md bg-slate-900/50 flex items-center justify-center p-4"
        >
          <div className="w-full max-w-[420px] rounded-2xl bg-white border border-blue-200 border-t-4 border-t-blue-600 shadow-2xl p-6 text-center">
            <div className="w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto mb-3.5">
              <ShieldCheck className="w-6 h-6" aria-hidden="true" />
            </div>

            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[10px] font-bold uppercase tracking-wider mb-2.5">
              Agente Local KILLAgent
            </span>

            <h2
              id="login-pin-overlay-title"
              className="text-[16px] font-bold text-slate-900 tracking-tight mb-2"
            >
              Ventana de Seguridad Activa en KILLAgent
            </h2>

            <p className="text-[12.5px] leading-relaxed text-slate-600 mb-3">
              Siga las instrucciones en el aplicativo local KILLAgent: inserte su DNIe si aún no
              está conectado e ingrese su PIN. Esta interfaz permanecerá bloqueada hasta completar o
              cancelar la validación.
            </p>

            <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-3 py-2 text-[11px] font-medium text-slate-500">
              Una vez insertado su DNIe 3.0, no lo retire de la lectora durante este proceso.
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
