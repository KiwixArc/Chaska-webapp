/* eslint-disable react-refresh/only-export-components */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { ENV } from '../../config/env';
import {
  HardwareLockOverlay,
  type HardwareLockStatus,
} from '../../features/iam/components/HardwareLockOverlay';
import { authService } from '../../features/iam/services/authService';
import { hardwareSessionService } from '../../features/iam/services/hardwareSessionService';
import type {
  AuthenticatedSessionResource,
  RoleType,
  SystemPermission,
} from '../../features/iam/types/iam.types';
import { ApiError } from '../api/apiError';
import { useKillAgent } from '../hardware/KillAgentProvider';
import { isAbortError, isKillAgentError } from '../hardware/killAgentClient';
import { tokenStore } from './tokenStore';

const HARDWARE_LOCK_TIMEOUT_SECONDS = 60;

const LOCK_KILLAGENT_ERROR_MESSAGES: Record<string, string> = {
  PIN_INCORRECT: 'El PIN ingresado es incorrecto. Intente nuevamente.',
  PIN_LOCKED:
    'Su DNIe ha sido bloqueado por agotar los 3 intentos de PIN. Cierre sesión y acuda a RENIEC con su código PUK.',
  PIN_TIMEOUT:
    'Tiempo de espera agotado esperando el ingreso del PIN en KILLAgent. Presione "Reintentar Validación PIN" para reintentar.',
  USER_CANCELLED:
    'Validación cancelada en KILLAgent. Presione "Reintentar Validación PIN" cuando esté listo.',
  CARD_NOT_PRESENT:
    'No se detectó el DNIe en la lectora. Inserte su tarjeta para continuar.',
  CERTIFICATE_EXPIRED:
    'El certificado digital X.509 de su DNIe ha caducado. Debe renovarlo en RENIEC.',
  PKCS11_ERROR:
    'Error de lectura criptográfica PKCS#11. Verifique su lectora y middleware IDEMIA.',
  OPERATION_IN_PROGRESS:
    'Ya existe una solicitud de verificación con PIN en curso en su estación.',
  UNAUTHORIZED_ORIGIN:
    'Origen web no autorizado por la lista blanca Zero Trust del agente local.',
  INVALID_SIGNING_INTENT:
    'La autorización criptográfica (signingIntent) es inválida o ha expirado. Reintente la validación.',
};

/**
 * Contrato del contexto de autenticación, sesión en memoria y bloqueo hardware Zero Trust.
 */
interface AuthContextValue {
  session: AuthenticatedSessionResource | null;
  isAuthenticated: boolean;
  securityAlert: string | null;
  hardwareLockStatus: HardwareLockStatus;
  lockSecondsRemaining: number;
  lockError: string | null;
  lockAttemptsRemaining: number | null;
  verifyReinsertedDnie: () => Promise<void>;
  dismissSecurityAlert: () => void;
  establishSession: (sessionData: AuthenticatedSessionResource) => void;
  logout: (reason?: string) => Promise<void>;
  hasRole: (role: RoleType) => boolean;
  hasPermission: (permission: SystemPermission) => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

/**
 * Normaliza permisos atómicos entre notación enum ("ACCOUNTS_CREATE") y notación URI ("accounts:create")
 */
function normalizePermission(perm: string): string {
  return perm.trim().toLowerCase().replace(/:/g, '_');
}

/**
 * Proveedor maestro de autenticación Zero Trust y presencia física continua de hardware (DNIe 3.0).
 *
 * Responsabilidades principales:
 * - Sincronizar la sesión JWT en memoria (`tokenStore`) y exponer `hasRole` / `hasPermission`.
 * - Escuchar invalidaciones HTTP 401 desde `apiClient` y registrar el manejador Step-Up PIN (HTTP 428).
 * - Ejecutar el Kill-Switch preventivo ante `CARD_REMOVED` (<10ms) mostrando {@link HardwareLockOverlay}
 *   con cuenta regresiva de 60s y revalidación automática criptográfica al reinsertar el DNIe.
 * - Enviar heartbeat periódico (`PATCH /api/v1/hardware-token-sessions/{sessionId}`) cada 35s.
 */
export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [session, setSessionState] = useState<AuthenticatedSessionResource | null>(() =>
    tokenStore.getSession()
  );
  const [securityAlert, setSecurityAlert] = useState<string | null>(null);
  const [hardwareLockStatus, setHardwareLockStatus] =
    useState<HardwareLockStatus>('UNLOCKED');
  const [lockSecondsRemaining, setLockSecondsRemaining] = useState<number>(
    HARDWARE_LOCK_TIMEOUT_SECONDS
  );
  const [lockError, setLockError] = useState<string | null>(null);
  const [lockAttemptsRemaining, setLockAttemptsRemaining] = useState<number | null>(null);

  const hardwareLockStatusRef = useRef<HardwareLockStatus>('UNLOCKED');
  const isVerifyingUnlockRef = useRef(false);
  const unlockAbortControllerRef = useRef<AbortController | null>(null);
  const verificationRunIdRef = useRef(0);
  const timeoutTriggeredRef = useRef(false);

  const {
    isConnected,
    hardwareStatus,
    queryHardwareStatus,
    registerKillSwitchHandler,
    registerCardInsertedHandler,
    signAuthChallenge,
  } = useKillAgent();

  const resetLockState = useCallback(() => {
    verificationRunIdRef.current += 1;
    isVerifyingUnlockRef.current = false;
    timeoutTriggeredRef.current = false;
    if (unlockAbortControllerRef.current) {
      unlockAbortControllerRef.current.abort();
      unlockAbortControllerRef.current = null;
    }
    hardwareLockStatusRef.current = 'UNLOCKED';
    setHardwareLockStatus('UNLOCKED');
    setLockSecondsRemaining(HARDWARE_LOCK_TIMEOUT_SECONDS);
    setLockError(null);
    setLockAttemptsRemaining(null);
  }, []);

  const establishSession = useCallback(
    (sessionData: AuthenticatedSessionResource) => {
      resetLockState();
      tokenStore.setSession(sessionData);
      setSessionState(sessionData);
      setSecurityAlert(null);
    },
    [resetLockState]
  );

  const logout = useCallback(
    async (reason?: string) => {
      resetLockState();
      const current = tokenStore.getSession();
      if (current?.hardwareTokenSessionId) {
        try {
          await hardwareSessionService.revokeOnCardRemoval(current.hardwareTokenSessionId);
        } catch {
          // Ignorar errores de red durante cierre de sesión de emergencia
        }
      }
      tokenStore.clearSession();
      setSessionState(null);
      if (reason) {
        setSecurityAlert(reason);
      }
    },
    [resetLockState]
  );

  const verifyReinsertedDnie = useCallback(async () => {
    const activeSession = tokenStore.getSession();
    if (!activeSession) {
      return;
    }
    if (hardwareLockStatusRef.current !== 'WAITING_REINSERTION') {
      return;
    }
    if (isVerifyingUnlockRef.current || timeoutTriggeredRef.current) {
      return;
    }

    isVerifyingUnlockRef.current = true;
    const runId = ++verificationRunIdRef.current;
    const controller = new AbortController();
    unlockAbortControllerRef.current = controller;
    const { signal } = controller;

    setLockError(null);
    setLockAttemptsRemaining(null);

    try {
      const status = await queryHardwareStatus();
      if (signal.aborted || verificationRunIdRef.current !== runId || !tokenStore.getSession()) {
        return;
      }

      if (!status) {
        setLockError('No se pudo comunicar con el agente local KILLAgent.');
        return;
      }
      if (!status.readerPresent) {
        setLockError('No se detectó una lectora de tarjetas conectada.');
        return;
      }
      if (!status.cardPresent) {
        setLockError(
          'No se detectó un DNIe en la lectora. Inserte su tarjeta para continuar.'
        );
        return;
      }

      hardwareLockStatusRef.current = 'VERIFYING_PIN';
      setHardwareLockStatus('VERIFYING_PIN');

      const challenge = await authService.issueReauthChallenge();
      if (signal.aborted || verificationRunIdRef.current !== runId || !tokenStore.getSession()) {
        return;
      }

      const signed = await signAuthChallenge(challenge.nonce, {
        timeoutMs: 31_500,
        operationTitle: 'Desbloqueo de Sesión Activa',
        operationDescription:
          'Reingrese su PIN para validar que el DNIe pertenece al usuario ' +
          activeSession.username,
        signal,
        ...(challenge.signingIntent ? { signingIntent: challenge.signingIntent } : {}),
      });

      if (signal.aborted || verificationRunIdRef.current !== runId || !tokenStore.getSession()) {
        return;
      }

      hardwareLockStatusRef.current = 'VERIFYING_BACKEND';
      setHardwareLockStatus('VERIFYING_BACKEND');

      const verification = await authService.verifyHardwareReauth({
        nonce: signed.nonce || challenge.nonce,
        signedNonce: signed.signedNonce,
        clientCertificatePem: signed.clientCertificatePem,
        hardwareTokenSessionId: activeSession.hardwareTokenSessionId,
      });

      if (signal.aborted || verificationRunIdRef.current !== runId || !tokenStore.getSession()) {
        return;
      }

      if (verification.verified) {
        hardwareLockStatusRef.current = 'UNLOCKED';
        setHardwareLockStatus('UNLOCKED');
        setLockSecondsRemaining(HARDWARE_LOCK_TIMEOUT_SECONDS);
        setLockError(null);
        setLockAttemptsRemaining(null);
      } else {
        hardwareLockStatusRef.current = 'WAITING_REINSERTION';
        setHardwareLockStatus('WAITING_REINSERTION');
        setLockError(
          `El DNIe insertado no coincide con la sesión activa (DNI ${activeSession.documentNumber}).`
        );
      }
    } catch (err: unknown) {
      if (
        signal.aborted ||
        verificationRunIdRef.current !== runId ||
        !tokenStore.getSession() ||
        timeoutTriggeredRef.current ||
        isAbortError(err)
      ) {
        return;
      }

      hardwareLockStatusRef.current = 'WAITING_REINSERTION';
      setHardwareLockStatus('WAITING_REINSERTION');

      if (isKillAgentError(err)) {
        if (typeof err.attemptsRemaining === 'number') {
          setLockAttemptsRemaining(err.attemptsRemaining);
        }
        setLockError(
          LOCK_KILLAGENT_ERROR_MESSAGES[err.errorCode] ||
            err.message ||
            'Error en el agente criptográfico local al validar el DNIe.'
        );
        return;
      }

      if (err instanceof ApiError) {
        setLockError(err.userMessage);
        return;
      }

      if (err instanceof Error) {
        setLockError(err.message);
        return;
      }

      setLockError('No se pudo verificar el DNIe reinsertado. Intente nuevamente.');
    } finally {
      if (verificationRunIdRef.current === runId) {
        isVerifyingUnlockRef.current = false;
        if (unlockAbortControllerRef.current === controller) {
          unlockAbortControllerRef.current = null;
        }
      }
    }
  }, [queryHardwareStatus, signAuthChallenge]);

  // Cleanup de operaciones pendientes al desmontar
  useEffect(() => {
    return () => {
      unlockAbortControllerRef.current?.abort();
    };
  }, []);

  // 1. Escuchar expiración 401 desde el interceptor HTTP
  useEffect(() => {
    return tokenStore.onSessionInvalidated((reason) => {
      resetLockState();
      setSessionState(null);
      setSecurityAlert(reason);
    });
  }, [resetLockState]);

  // 2. Registrar manejador Step-Up PIN (428 Precondition Required)
  useEffect(() => {
    tokenStore.registerStepUpPinHandler(async () => {
      if (hardwareLockStatusRef.current !== 'UNLOCKED') {
        return false;
      }
      try {
        const stepUpNonce = Array.from(crypto.getRandomValues(new Uint8Array(32)))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
        await signAuthChallenge(stepUpNonce, {
          operationTitle: "Validación de Seguridad Ch'asca",
          operationDescription:
            'Revalidación de PIN requerida para completar la operación solicitada.',
        });
        return true;
      } catch {
        return false;
      }
    });
    return () => tokenStore.registerStepUpPinHandler(null);
  }, [signAuthChallenge]);

  // 3. Kill-Switch Hardware en Tiempo Real (<10ms al retirar el DNIe)
  //    En sesión activa bloquea la UI por 60s esperando reinserción y revalidación.
  useEffect(() => {
    return registerKillSwitchHandler(() => {
      const activeSession = tokenStore.getSession();
      if (!activeSession) {
        setSecurityAlert('DNIe retirado. Operación cancelada por seguridad.');
        return;
      }

      if (hardwareLockStatusRef.current === 'UNLOCKED') {
        timeoutTriggeredRef.current = false;
        hardwareLockStatusRef.current = 'WAITING_REINSERTION';
        setHardwareLockStatus('WAITING_REINSERTION');
        setLockSecondsRemaining(HARDWARE_LOCK_TIMEOUT_SECONDS);
        setLockError(null);
        setLockAttemptsRemaining(null);
        return;
      }

      if (isVerifyingUnlockRef.current) {
        verificationRunIdRef.current += 1;
        isVerifyingUnlockRef.current = false;
        if (unlockAbortControllerRef.current) {
          unlockAbortControllerRef.current.abort();
          unlockAbortControllerRef.current = null;
        }
        hardwareLockStatusRef.current = 'WAITING_REINSERTION';
        setHardwareLockStatus('WAITING_REINSERTION');
        setLockError('DNIe retirado nuevamente. Inserte su tarjeta para continuar.');
        setLockAttemptsRemaining(null);
      }
    });
  }, [registerKillSwitchHandler]);

  // 4. Revalidación automática cuando el usuario reinserta el DNIe durante el bloqueo
  useEffect(() => {
    return registerCardInsertedHandler(() => {
      if (
        tokenStore.getSession() &&
        hardwareLockStatusRef.current === 'WAITING_REINSERTION' &&
        !isVerifyingUnlockRef.current &&
        !timeoutTriggeredRef.current
      ) {
        void verifyReinsertedDnie();
      }
    });
  }, [registerCardInsertedHandler, verifyReinsertedDnie]);

  // 5. Cuenta regresiva de 60 segundos mientras la sesión está bloqueada
  useEffect(() => {
    if (!session || hardwareLockStatus === 'UNLOCKED') {
      return;
    }

    const intervalId = window.setInterval(() => {
      setLockSecondsRemaining((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);

    return () => window.clearInterval(intervalId);
  }, [session, hardwareLockStatus]);

  // 6. Cierre automático de sesión al agotarse los 60 segundos
  useEffect(() => {
    if (!session || hardwareLockStatus === 'UNLOCKED' || lockSecondsRemaining > 0) {
      return;
    }
    if (timeoutTriggeredRef.current) {
      return;
    }
    timeoutTriggeredRef.current = true;
    verificationRunIdRef.current += 1;
    isVerifyingUnlockRef.current = false;
    if (unlockAbortControllerRef.current) {
      unlockAbortControllerRef.current.abort();
      unlockAbortControllerRef.current = null;
    }

    void logout('Tiempo límite (60s) agotado tras retirar el DNIe. Sesión cerrada por seguridad.');
  }, [session, hardwareLockStatus, lockSecondsRemaining, logout]);

  // 7. Heartbeat periódico cada 35 segundos mientras la sesión esté activa y desbloqueada
  useEffect(() => {
    if (!session?.hardwareTokenSessionId || hardwareLockStatus !== 'UNLOCKED') {
      return;
    }

    const intervalId = setInterval(() => {
      hardwareSessionService.sendHeartbeat(session.hardwareTokenSessionId).catch(() => {
        // Si el backend rechaza el heartbeat con 401, el interceptor limpiará la sesión
      });
    }, ENV.HARDWARE_HEARTBEAT_INTERVAL_MS);

    return () => clearInterval(intervalId);
  }, [session?.hardwareTokenSessionId, hardwareLockStatus]);

  const hasRole = useCallback(
    (role: RoleType): boolean => {
      return Boolean(session?.activeRoles?.includes(role));
    },
    [session]
  );

  const hasPermission = useCallback(
    (permission: SystemPermission): boolean => {
      if (!session?.activePermissions) return false;
      const target = normalizePermission(permission);
      return session.activePermissions.some((p) => normalizePermission(p) === target);
    },
    [session]
  );

  const dismissSecurityAlert = useCallback(() => setSecurityAlert(null), []);

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      isAuthenticated: session !== null,
      securityAlert,
      hardwareLockStatus,
      lockSecondsRemaining,
      lockError,
      lockAttemptsRemaining,
      verifyReinsertedDnie,
      dismissSecurityAlert,
      establishSession,
      logout,
      hasRole,
      hasPermission,
    }),
    [
      session,
      securityAlert,
      hardwareLockStatus,
      lockSecondsRemaining,
      lockError,
      lockAttemptsRemaining,
      verifyReinsertedDnie,
      dismissSecurityAlert,
      establishSession,
      logout,
      hasRole,
      hasPermission,
    ]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
      {session && hardwareLockStatus !== 'UNLOCKED' && (
        <HardwareLockOverlay
          session={session}
          lockStatus={hardwareLockStatus}
          secondsRemaining={lockSecondsRemaining}
          errorMessage={lockError}
          attemptsRemaining={lockAttemptsRemaining}
          isConnected={isConnected}
          hardwareStatus={hardwareStatus}
          onRetryVerify={verifyReinsertedDnie}
          onLogout={() => logout()}
        />
      )}
    </AuthContext.Provider>
  );
};

/**
 * Hook de acceso al estado de sesión Zero Trust, bloqueo por hardware y utilidades RBAC.
 * Debe utilizarse dentro de `<AuthProvider>`.
 */
export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth debe utilizarse dentro de un <AuthProvider>');
  }
  return context;
}
