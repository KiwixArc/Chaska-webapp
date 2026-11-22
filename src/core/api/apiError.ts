import type { ErrorResponseResource } from '../../features/iam/types/iam.types';

/**
 * Excepción tipada para errores de la API de Ch'asca.
 * Encapsula la estructura sanitizada ErrorResponseResource devuelta por Spring Boot.
 */
export class ApiError extends Error {
  public readonly status: number;
  public readonly userMessage: string;
  public readonly timestamp: string;
  public readonly details?: Record<string, string>;
  public readonly isNetworkError: boolean;

  constructor(params: {
    status: number;
    userMessage: string;
    timestamp?: string;
    details?: Record<string, string>;
    isNetworkError?: boolean;
  }) {
    super(params.userMessage);
    this.name = 'ApiError';
    this.status = params.status;
    this.userMessage = params.userMessage;
    this.timestamp = params.timestamp || new Date().toISOString();
    this.details = params.details;
    this.isNetworkError = Boolean(params.isNetworkError);
  }

  public static fromPayload(
    payload: Partial<ErrorResponseResource> | undefined,
    fallbackStatus = 500,
    fallbackMessage = 'Error inesperado al comunicarse con el servidor institucional.'
  ): ApiError {
    return new ApiError({
      status: payload?.status ?? fallbackStatus,
      userMessage: payload?.userMessage || fallbackMessage,
      timestamp: payload?.timestamp,
      details: payload?.details,
    });
  }
}

