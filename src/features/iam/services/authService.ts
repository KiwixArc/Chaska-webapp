import { apiClient } from '../../../core/api/apiClient';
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
   * Revalidación de Hardware en Sesión Activa: Emisión de Desafío Nonce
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
};

