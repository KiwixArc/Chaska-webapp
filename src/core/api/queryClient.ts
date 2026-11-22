import { QueryClient } from '@tanstack/react-query';
import { ApiError } from './apiError';

/**
 * Configuración profesional de TanStack QueryClient.
 * Evita reintentos innecesarios en errores de cliente (400, 401, 403, 404, 409, 428).
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) => {
        if (error instanceof ApiError) {
          if ([400, 401, 403, 404, 409, 428].includes(error.status)) {
            return false;
          }
        }
        return failureCount < 2;
      },
    },
    mutations: {
      retry: false,
    },
  },
});

