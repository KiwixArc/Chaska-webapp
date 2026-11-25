import axios, { type AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { ENV } from '../../config/env';
import type { ErrorResponseResource, ResourceSensitivity } from '../../features/iam/types/iam.types';
import { tokenStore } from '../auth/tokenStore';
import { ApiError } from './apiError';

/**
 * Extensión de configuración de Axios para soportar cabeceras contextuales ABAC Zero Trust
 */
declare module 'axios' {
  export interface AxiosRequestConfig {
    targetSensitivity?: ResourceSensitivity;
    stepUpPinVerified?: boolean;
    _retriedStepUp?: boolean;
  }
}

const PUBLIC_AUTH_PATHS = [
  '/api/v1/authentication/challenges',
  '/api/v1/authentication/sign-in',
];

/**
 * Instancia Axios centralizada para todas las llamadas REST contra la API Ch'asca (`/api/v1/**`).
 * Configura `baseURL`, timeout institucional y cabeceras JSON por defecto.
 */
export const apiClient = axios.create({
  baseURL: ENV.API_BASE_URL,
  timeout: ENV.API_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json;charset=UTF-8',
    Accept: 'application/json;charset=UTF-8',
  },
});

/**
 * Interceptor de Petición:
 * 1. Inyecta Authorization: Bearer <accessToken> en todas las rutas protegidas.
 * 2. Añade cabeceras ABAC Zero Trust (X-Target-Sensitivity, X-Step-Up-Pin-Verified) cuando corresponda.
 */
apiClient.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const isPublicPath = PUBLIC_AUTH_PATHS.some((path) => config.url?.includes(path));

    if (!isPublicPath) {
      const token = tokenStore.getAccessToken();
      if (token) {
        config.headers.set('Authorization', `Bearer ${token}`);
      }
    }

    if (config.data instanceof FormData) {
      config.headers.delete('Content-Type');
    }

    if (config.targetSensitivity) {
      config.headers.set('X-Target-Sensitivity', config.targetSensitivity);
    }

    if (typeof config.stepUpPinVerified === 'boolean') {
      config.headers.set('X-Step-Up-Pin-Verified', String(config.stepUpPinVerified));
    } else if (
      config.targetSensitivity === 'RESTRICTED' &&
      tokenStore.isStepUpRecentlyVerified()
    ) {
      config.headers.set('X-Step-Up-Pin-Verified', 'true');
    }

    return config;
  },
  (error) => Promise.reject(error)
);

/**
 * Interceptor de Respuesta:
 * 1. Maneja 428 Precondition Required (Step-Up PIN en caliente vía KILLAgent) y reintenta automáticamente.
 * 2. Maneja 401 Unauthorized invalidando la sesión en memoria cuando el token expira.
 * 3. Normaliza cualquier error al contrato ErrorResponseResource (ApiError).
 */
apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError<ErrorResponseResource>) => {
    const originalConfig = error.config;
    const status = error.response?.status;

    // Manejo de 428 Precondition Required: Step-Up PIN Re-authentication
    if (status === 428 && originalConfig && !originalConfig._retriedStepUp) {
      originalConfig._retriedStepUp = true;
      const verified = await tokenStore.requestStepUpPinVerification();
      if (verified) {
        originalConfig.stepUpPinVerified = true;
        return apiClient.request(originalConfig);
      }
    }

    // Manejo de 401 Unauthorized en rutas protegidas
    const isPublicPath = PUBLIC_AUTH_PATHS.some((path) => originalConfig?.url?.includes(path));
    if (status === 401 && !isPublicPath) {
      tokenStore.clearSession(
        error.response?.data?.userMessage ||
          'Su sesión institucional ha expirado. Por favor autentíquese nuevamente.'
      );
    }

    if (!error.response) {
      return Promise.reject(
        new ApiError({
          status: 0,
          userMessage:
            'No se pudo establecer conexión con el servidor institucional Ch\'asca API.',
          isNetworkError: true,
        })
      );
    }

    let responseData: Partial<ErrorResponseResource> | undefined = error.response.data;
    if (
      typeof Blob !== 'undefined' &&
      responseData instanceof Blob &&
      responseData.type.toLowerCase().includes('json')
    ) {
      try {
        const jsonText = await responseData.text();
        responseData = JSON.parse(jsonText) as Partial<ErrorResponseResource>;
      } catch {
        responseData = undefined;
      }
    }

    return Promise.reject(
      ApiError.fromPayload(
        responseData,
        status,
        'Error al procesar la solicitud en el servidor.'
      )
    );
  }
);

