import { apiClient } from '../../../core/api/apiClient';
import type {
  HardwareTokenSessionResource,
  OpenHardwareTokenSessionRequest,
} from '../types/iam.types';

/**
 * Servicio de Telemetría de Tarjeta Inteligente (/api/v1/hardware-token-sessions)
 * Gestiona apertura, heartbeat periódico (30-45s) y revocación inmediata por extracción (Kill-Switch).
 */
export const hardwareSessionService = {
  /**
   * Apertura explícita de sesión de hardware
   */
  async openSession(
    payload: OpenHardwareTokenSessionRequest
  ): Promise<HardwareTokenSessionResource> {
    const { data } = await apiClient.post<HardwareTokenSessionResource>(
      '/api/v1/hardware-token-sessions',
      payload
    );
    return data;
  },

  /**
   * Heartbeat periódico cada 30-45 segundos para mantener viva la sesión de hardware (TTL 120s en backend)
   */
  async sendHeartbeat(sessionId: string): Promise<void> {
    await apiClient.patch(`/api/v1/hardware-token-sessions/${encodeURIComponent(sessionId)}`);
  },

  /**
   * Revocación inmediata cuando KILLAgent reporta CARD_REMOVED (< 10ms)
   */
  async revokeOnCardRemoval(sessionId: string): Promise<void> {
    await apiClient.delete(`/api/v1/hardware-token-sessions/${encodeURIComponent(sessionId)}`);
  },

  /**
   * Consulta la sesión de token de hardware activa para una cuenta
   */
  async getActiveSessionByAccount(accountId: string): Promise<HardwareTokenSessionResource> {
    const { data } = await apiClient.get<HardwareTokenSessionResource>(
      `/api/v1/hardware-token-sessions/by-account/${encodeURIComponent(accountId)}`
    );
    return data;
  },
};

