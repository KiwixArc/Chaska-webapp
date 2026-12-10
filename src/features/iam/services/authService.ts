import { apiClient } from '../../../core/api/apiClient';
import { tokenStore } from '../../../core/auth/tokenStore';
import type {
  AuthChallengePayload,
  SignAuthChallengeOptions,
} from '../../../core/hardware/killAgent.types';
import type {
  AuthenticatedSessionResource,
  ChallengeResource,
  HardwareReauthVerificationResource,
  IssueChallengeRequest,
  SignInWithDnieRequest,
  VerifyHardwareReauthRequest,
} from '../types/iam.types';

/**
 * Servicio de Autenticación Zero Trust en 2 Fases (/api/v1/authentication)
 */
export const authService = {
  /**
   * Fase 1: Emisión de Desafío Criptográfico (Challenge Nonce)
   * POST /api/v1/authentication/challenges
   */
  async issueChallenge(payload: IssueChallengeRequest): Promise<ChallengeResource> {
    const { data } = await apiClient.post<ChallengeResource>(
      '/api/v1/authentication/challenges',
      payload
    );
    return data;
  },

  /**
   * Fase 2: Inicio de Sesión con Criptograma de Hardware y Certificado DNIe 3.0
   * POST /api/v1/authentication/sign-in
   */
  async signInWithDnie(payload: SignInWithDnieRequest): Promise<AuthenticatedSessionResource> {
    const { data } = await apiClient.post<AuthenticatedSessionResource>(
      '/api/v1/authentication/sign-in',
      payload
    );
    return data;
  },

  /**
   * Revalidación de Hardware en Sesión Activa: Emisión de Desafío Nonce con `signingIntent` Ed25519
   * POST /api/v1/authentication/reauth-challenges
   */
  async issueReauthChallenge(): Promise<ChallengeResource> {
    const { data } = await apiClient.post<ChallengeResource>(
      '/api/v1/authentication/reauth-challenges'
    );
    return data;
  },

  /**
   * Revalidación de Hardware en Sesión Activa: Verificación de Criptograma y Titularidad DNI
   * POST /api/v1/authentication/reauth-verify
   */
  async verifyHardwareReauth(
    payload: VerifyHardwareReauthRequest
  ): Promise<HardwareReauthVerificationResource> {
    const { data } = await apiClient.post<HardwareReauthVerificationResource>(
      '/api/v1/authentication/reauth-verify',
      payload
    );
    return data;
  },

  /**
   * Ejecuta un reto de re-autenticación hardware autenticado con `signingIntent` Ed25519 del backend
   * (`POST /api/v1/authentication/reauth-challenges` -> `KILLAgent.signAuthChallenge`).
   *
   * Reutilizado tanto por Step-Up PIN (HTTP 428) como por el flujo de preparación de firma PAdES (M3)
   * cuando `KILLAgent` fue reiniciado en medio de una sesión activa y necesita autenticar con PIN
   * para precargar en RAM el certificado `FIR` (`nonRepudiation`, ranura 1).
   */
  async executeHardwarePinReauth(
    signChallengeFn: (
      nonce: string,
      options?: number | SignAuthChallengeOptions
    ) => Promise<AuthChallengePayload>,
    options?: Omit<SignAuthChallengeOptions, 'signingIntent'>
  ): Promise<{ challenge: ChallengeResource; signed: AuthChallengePayload }> {
    const challenge = await this.issueReauthChallenge();
    if (options?.signal?.aborted) {
      throw new DOMException('Operación cancelada en KILLAgent.', 'AbortError');
    }
    const signed = await signChallengeFn(challenge.nonce, {
      ...options,
      ...(challenge.signingIntent ? { signingIntent: challenge.signingIntent } : {}),
    });
    tokenStore.markStepUpVerified();
    return { challenge, signed };
  },
};

