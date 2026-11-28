import { useMutation } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../core/api/apiError';
import { useAuth } from '../../../core/auth/AuthProvider';
import { useKillAgent } from '../../../core/hardware/KillAgentProvider';
import { isAbortError, isKillAgentError } from '../../../core/hardware/killAgentClient';
import { authService } from '../services/authService';
import type {
  AuthenticatedSessionResource,
  ChallengeResource,
  IssueChallengeRequest,
} from '../types/iam.types';

/**
 * Máquina de estados del flujo de autenticación Zero Trust en 2 fases.
 */
export type LoginStepStatus =
  | 'IDLE_STEP_1'
  | 'ISSUING_CHALLENGE'
  | 'WAITING_DNIE_SIGNATURE'
  | 'VERIFYING_CRYPTOGRAM'
  | 'AUTHENTICATED'
  | 'ERROR';

const KILL_AGENT_ERROR_MESSAGES: Record<string, string> = {
  PIN_INCORRECT: 'El PIN ingresado es incorrecto.',
  PIN_LOCKED:
    'Su DNIe ha sido bloqueado por agotar los 3 intentos de PIN. Acuda a una agencia RENIEC con su código PUK.',
  PIN_TIMEOUT:
    'Tiempo de espera agotado esperando la inserción del DNIe o el ingreso del PIN en KILLAgent. Presione "Reintentar Verificación DNIe" para volver a intentarlo.',
  CARD_NOT_PRESENT:
    'No se detectó la lectora o el DNIe 3.0 en el tiempo esperado. Por favor inserte su tarjeta y presione "Reintentar Verificación DNIe".',
  USER_CANCELLED: 'Operación cancelada por el usuario en la ventana de seguridad.',
  CERTIFICATE_EXPIRED:
    'El certificado digital X.509 de su DNIe ha caducado. Debe renovarlo en RENIEC.',
  PKCS11_ERROR:
    'Error de lectura criptográfica PKCS#11. Verifique el middleware IDEMIA IDPlugClassic.',
  OPERATION_IN_PROGRESS:
    'Ya existe una solicitud de verificación con PIN en curso en su estación.',
  UNAUTHORIZED_ORIGIN:
    'Origen web no autorizado por la lista blanca Zero Trust del agente local.',
  INVALID_SIGNING_INTENT:
    'La autorización criptográfica de autenticación (signingIntent) es inválida o expiró. Intente iniciar sesión nuevamente.',
};

const KILLAGENT_DISCONNECTED_MESSAGE =
  'El agente local KILLAgent no está conectado. Inicie KILLAgent en su equipo y vuelva a intentarlo.';

/**
 * Hook orquestador del Login Zero Trust en 2 Fases (Credenciales + DNIe 3.0 vía `KILLAgent`).
 *
 * Flujo:
 * 1. Verifica conectividad WebSocket con `KILLAgent` (`127.0.0.1:3000`).
 * 2. Fase 1: Envía `{ username, password }` a `POST /api/v1/authentication/challenges` y obtiene el `nonce`.
 * 3. Puente Local: Delega `signAuthChallenge(nonce)` a `KILLAgent` (captura segura de PIN en ventana nativa).
 * 4. Fase 2: Envía `{ nonce, signedNonce, clientCertificatePem, wsConnectionId }` a `POST /api/v1/authentication/sign-in`
 *    y consolida la sesión en memoria mediante `AuthProvider.establishSession`.
 */
export function useZeroTrustLogin() {
  const { establishSession } = useAuth();
  const {
    isConnected,
    isCardReady,
    hardwareStatus,
    wsConnectionId,
    isCheckingHardware,
    retryConnection,
    queryHardwareStatus,
    signAuthChallenge,
    registerKillSwitchHandler,
  } = useKillAgent();

  const [stepStatus, setStepStatus] = useState<LoginStepStatus>('IDLE_STEP_1');
  const [activeChallenge, setActiveChallenge] = useState<ChallengeResource | null>(null);
  const [credentialsErrorMessage, setCredentialsErrorMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [attemptsRemaining, setAttemptsRemaining] = useState<number | null>(null);
  const [isValidatingCredentials, setIsValidatingCredentials] = useState(false);

  const stepStatusRef = useRef<LoginStepStatus>('IDLE_STEP_1');
  const abortControllerRef = useRef<AbortController | null>(null);

  const updateStepStatus = useCallback((nextStatus: LoginStepStatus) => {
    stepStatusRef.current = nextStatus;
    setStepStatus(nextStatus);
  }, []);

  useEffect(() => {
    return registerKillSwitchHandler(() => {
      if (stepStatusRef.current === 'WAITING_DNIE_SIGNATURE') {
        abortControllerRef.current?.abort();
      }
    });
  }, [registerKillSwitchHandler]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Mutación Fase 1: POST /api/v1/authentication/challenges
  const challengeMutation = useMutation({
    mutationFn: (credentials: IssueChallengeRequest) => authService.issueChallenge(credentials),
  });

  // Mutación Fase 2: POST /api/v1/authentication/sign-in
  const signInMutation = useMutation({
    mutationFn: authService.signInWithDnie,
  });

  /**
   * Paso 4: Confirma alcance con KILLAgent -> delega inserción de DNIe + validación de PIN ->
   * remite criptograma al Backend IAM (OCSP/CRL) -> establece sesión JWT.
   */
  const executePhase2WithChallenge = useCallback(
    async (challenge: ChallengeResource): Promise<AuthenticatedSessionResource | null> => {
      setErrorMessage(null);
      setCredentialsErrorMessage(null);
      setAttemptsRemaining(null);

      // 1. Confirmar que KILLAgent sigue accesible (en Login permitimos continuar aun sin lectora/tarjeta)
      const status = await queryHardwareStatus();
      if (!status) {
        updateStepStatus('ERROR');
        setErrorMessage('Se perdió la conexión con el agente local KILLAgent.');
        return null;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      updateStepStatus('WAITING_DNIE_SIGNATURE');

      try {
        // 2. Solicitar validación criptográfica del Nonce al daemon local KILLAgent (127.0.0.1:3000)
        const signedPayload = await signAuthChallenge(challenge.nonce, {
          timeoutMs: 65_000,
          waitForCard: true,
          operationTitle: "Verificación de Identidad Ch'asca",
          operationDescription: 'Inicio de Sesión Institucional (Inserte su DNIe y valide su PIN)',
          signal: controller.signal,
          ...(challenge.signingIntent ? { signingIntent: challenge.signingIntent } : {}),
        });

        // 3. Remitir paquete criptográfico al Backend IAM (/api/v1/authentication/sign-in)
        updateStepStatus('VERIFYING_CRYPTOGRAM');
        const detectedReaderName =
          signedPayload.metadata?.readerName ||
          status.readerName ||
          hardwareStatus.readerName ||
          undefined;
        const session = await signInMutation.mutateAsync({
          nonce: signedPayload.nonce || challenge.nonce,
          signedNonce: signedPayload.signedNonce,
          clientCertificatePem: signedPayload.clientCertificatePem,
          wsConnectionId:
            signedPayload.wsConnectionId || wsConnectionId || 'ws-killagent-local',
          readerName: detectedReaderName,
        });

        establishSession(session);
        updateStepStatus('AUTHENTICATED');
        return session;
      } catch (err: unknown) {
        updateStepStatus('ERROR');

        if (isAbortError(err)) {
          setErrorMessage(
            'DNIe retirado durante la verificación. Inserte su tarjeta y presione "Reintentar Verificación DNIe".'
          );
          return null;
        }

        // Manejo estructurado de errores de KILLAgent
        if (isKillAgentError(err)) {
          if (typeof err.attemptsRemaining === 'number') {
            setAttemptsRemaining(err.attemptsRemaining);
          }
          const friendly =
            err.errorCode === 'PIN_TIMEOUT' || err.errorCode === 'CARD_NOT_PRESENT'
              ? KILL_AGENT_ERROR_MESSAGES[err.errorCode]
              : err.message ||
                KILL_AGENT_ERROR_MESSAGES[err.errorCode] ||
                'Error en el agente criptográfico local.';
          setErrorMessage(friendly);
          return null;
        }

        // Manejo estructurado de errores REST API (ErrorResponseResource)
        if (err instanceof ApiError) {
          if (err.details?.failedFilter === 'PHASE_2_NONCE_EXPIRED_OR_CONSUMED') {
            setActiveChallenge(null);
          }
          setErrorMessage(err.userMessage);
          return null;
        }

        if (err instanceof Error) {
          setErrorMessage(err.message);
          return null;
        }

        setErrorMessage('No se pudo completar la autenticación criptográfica DNIe 3.0.');
        return null;
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    [
      queryHardwareStatus,
      signAuthChallenge,
      signInMutation,
      wsConnectionId,
      hardwareStatus.readerName,
      establishSession,
      updateStepStatus,
    ]
  );

  /**
   * Pasos 1 -> 2 -> 3 -> 4:
   * Valida conexión con KILLAgent ANTES de llamar al backend -> Fase 1 (Credenciales) -> Fase 2 (DNIe 3.0)
   */
  const submitCredentialsPhase1 = useCallback(
    async (credentials: IssueChallengeRequest) => {
      setCredentialsErrorMessage(null);
      setErrorMessage(null);
      setAttemptsRemaining(null);
      setActiveChallenge(null);
      setIsValidatingCredentials(true);

      let challenge: ChallengeResource;
      try {
        // Paso 2: Validar que KILLAgent esté conectado antes de consultar el backend
        if (!isConnected) {
          const status = await retryConnection();
          if (!status) {
            updateStepStatus('ERROR');
            setCredentialsErrorMessage(KILLAGENT_DISCONNECTED_MESSAGE);
            return;
          }
        }

        // Paso 3: Validar usuario y contraseña en Backend IAM (POST /api/v1/authentication/challenges)
        updateStepStatus('ISSUING_CHALLENGE');
        challenge = await challengeMutation.mutateAsync(credentials);
        setActiveChallenge(challenge);
      } catch (err: unknown) {
        updateStepStatus('ERROR');
        if (err instanceof ApiError) {
          setCredentialsErrorMessage(err.userMessage);
        } else if (err instanceof Error) {
          setCredentialsErrorMessage(err.message);
        } else {
          setCredentialsErrorMessage('Error al validar las credenciales institucionales.');
        }
        return;
      } finally {
        setIsValidatingCredentials(false);
      }

      // Paso 4: Verificación de lectora/DNIe, PIN en KILLAgent y Sign-In en Backend
      await executePhase2WithChallenge(challenge);
    },
    [
      isConnected,
      retryConnection,
      challengeMutation,
      executePhase2WithChallenge,
      updateStepStatus,
    ]
  );

  /**
   * Permite reintentar la conexión con KILLAgent y/o re-ejecutar la verificación del desafío vigente
   */
  const retryHardwareOrSign = useCallback(async () => {
    setErrorMessage(null);
    setAttemptsRemaining(null);
    const status = await retryConnection();

    if (activeChallenge) {
      if (!status) {
        updateStepStatus('ERROR');
        setErrorMessage(KILLAGENT_DISCONNECTED_MESSAGE);
        return;
      }
      await executePhase2WithChallenge(activeChallenge);
      return;
    }

    if (!status) {
      updateStepStatus('ERROR');
      setErrorMessage(KILLAGENT_DISCONNECTED_MESSAGE);
    } else {
      updateStepStatus('IDLE_STEP_1');
    }
  }, [retryConnection, activeChallenge, executePhase2WithChallenge, updateStepStatus]);

  const resetLoginFlow = useCallback(() => {
    abortControllerRef.current?.abort();
    setActiveChallenge(null);
    setCredentialsErrorMessage(null);
    setErrorMessage(null);
    setAttemptsRemaining(null);
    updateStepStatus('IDLE_STEP_1');
  }, [updateStepStatus]);

  return {
    stepStatus,
    isWaitingForPinModal: stepStatus === 'WAITING_DNIE_SIGNATURE',
    activeChallenge,
    credentialsErrorMessage,
    errorMessage,
    attemptsRemaining,
    isSubmittingPhase1: isValidatingCredentials || challengeMutation.isPending,
    isVerifyingPhase2:
      stepStatus === 'WAITING_DNIE_SIGNATURE' ||
      stepStatus === 'VERIFYING_CRYPTOGRAM' ||
      signInMutation.isPending,
    isConnected,
    isCardReady,
    hardwareStatus,
    isCheckingHardware,
    submitCredentialsPhase1,
    retryHardwareOrSign,
    resetLoginFlow,
  };
}

