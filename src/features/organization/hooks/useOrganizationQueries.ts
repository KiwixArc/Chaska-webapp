import { useQuery } from '@tanstack/react-query';
import { useAuth } from '../../../core/auth/AuthProvider';
import { recordDocumentService } from '../../documents/services/recordDocumentService';
import { organizationService } from '../services/organizationService';

export const organizationQueryKeys = {
  all: ['organization'] as const,
  authProfile: (accountId: string | undefined) =>
    ['organization', 'auth-profile', accountId] as const,
  businessProfiles: ['organization', 'business-profiles', 'list'] as const,
  allUsers: ['organization', 'users', 'list'] as const,
  onboardingInvitations: ['organization', 'accounts', 'onboarding-invitations'] as const,
  me: (userId: string | undefined) => ['organization', 'users', 'me', userId] as const,
  myDepartments: (userId: string | undefined) =>
    ['organization', 'departments', 'me', userId] as const,
  allDepartments: ['organization', 'departments', 'list'] as const,
  departmentDetail: (departmentId: number | null) =>
    ['organization', 'departments', 'detail', departmentId] as const,
  departmentCollaborators: (departmentId: number | null) =>
    ['organization', 'departments', 'collaborators', departmentId] as const,
  userDocumentSeries: (userId: string | undefined) =>
    ['organization', 'document-series', 'user', userId] as const,
  documentSeries: (departmentId: number | null, includeSubDepartments = false) =>
    ['organization', 'document-series', departmentId, includeSubDepartments] as const,
  documentSeriesDetail: (seriesId: string | undefined) =>
    ['organization', 'document-series', 'detail', seriesId] as const,
  userExpedients: (userId: string | undefined) =>
    ['organization', 'expedients', 'user', userId] as const,
  expedients: (departmentId: number | null, includeSubDepartments = false) =>
    ['organization', 'expedients', departmentId, includeSubDepartments] as const,
  seriesExpedients: (seriesId: string | undefined) =>
    ['organization', 'expedients', 'series', seriesId] as const,
  expedientDetail: (expedientId: string | undefined) =>
    ['organization', 'expedients', 'detail', expedientId] as const,
  expedientDocuments: (expedientId: string | undefined) =>
    ['organization', 'documents', 'expedient', expedientId] as const,
};

/**
 * Hook del perfil de autorización del trabajador (GET /api/v1/business-profiles/me/authorization-profile)
 */
export function useAuthorizationProfileQuery() {
  const { isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.authProfile(session?.accountId),
    queryFn: () => organizationService.getAuthorizationProfile(),
    enabled: isAuthenticated && Boolean(session?.accountId),
    retry: false,
    staleTime: 60_000,
  });
}

/**
 * Hook del catálogo institucional de Cargos (GET /api/v1/business-profiles)
 */
export function useAllBusinessProfiles(enabled = true) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.businessProfiles,
    queryFn: () => organizationService.getAllBusinessProfiles(),
    enabled: isAuthenticated && enabled,
    staleTime: 120_000,
  });
}

/**
 * Hook del directorio completo de trabajadores (GET /api/v1/users)
 */
export function useAllUsers(enabled = true) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.allUsers,
    queryFn: () => organizationService.getAllUsers(),
    enabled: isAuthenticated && enabled,
  });
}

/**
 * Hook de invitaciones de incorporación con vigencia de 12 horas (GET /api/v1/accounts/onboarding-invitations)
 */
export function useOnboardingInvitations(enabled = true) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.onboardingInvitations,
    queryFn: () => organizationService.listOnboardingInvitations(),
    enabled: isAuthenticated && enabled,
  });
}

/**
 * Hook de perfil completo del trabajador autenticado (GET /api/v1/users/me)
 */
export function useCurrentUserProfile() {
  const { isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.me(session?.userId),
    queryFn: () => organizationService.getCurrentUserProfile(),
    enabled: isAuthenticated && Boolean(session?.userId),
  });
}

/**
 * Hook de departamentos asignados al trabajador autenticado (GET /api/v1/departments/me)
 */
export function useMyDepartments() {
  const { isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.myDepartments(session?.userId),
    queryFn: () => organizationService.getMyDepartments(),
    enabled: isAuthenticated && Boolean(session?.userId),
  });
}

/**
 * Hook del catálogo completo de departamentos (GET /api/v1/departments)
 */
export function useAllDepartments(enabled = true) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.allDepartments,
    queryFn: () => organizationService.listDepartments(),
    enabled: isAuthenticated && enabled,
  });
}

/**
 * Hook de detalle de un departamento y sus sub-departamentos (GET /api/v1/departments/{departmentId})
 */
export function useDepartmentDetail(departmentId: number | null) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.departmentDetail(departmentId),
    queryFn: () => organizationService.getDepartmentById(departmentId as number),
    enabled: isAuthenticated && departmentId !== null && departmentId > 0,
  });
}

/**
 * Hook de trabajadores reales de un departamento (GET /api/v1/users/by-department/{departmentId})
 */
export function useDepartmentCollaborators(departmentId: number | null) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.departmentCollaborators(departmentId),
    queryFn: () => organizationService.getDepartmentCollaborators(departmentId as number),
    enabled: isAuthenticated && departmentId !== null && departmentId > 0,
  });
}

/**
 * Hook de todas las series documentales visibles para el trabajador autenticado (GET /api/v1/document-series)
 */
export function useUserDocumentSeries(enabled = true) {
  const { isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.userDocumentSeries(session?.userId),
    queryFn: () => organizationService.getDocumentSeries(),
    enabled: isAuthenticated && enabled,
    retry: false,
  });
}

/**
 * Hook de series documentales reales de un departamento (GET /api/v1/document-series?departmentId={id}&includeSubDepartments={bool})
 */
export function useDepartmentDocumentSeries(
  departmentId: number | null,
  includeSubDepartments = false
) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.documentSeries(departmentId, includeSubDepartments),
    queryFn: () =>
      organizationService.getDocumentSeries(departmentId, includeSubDepartments),
    enabled: isAuthenticated && departmentId !== null && departmentId > 0,
    retry: false,
  });
}

/**
 * Hook de detalle de una serie documental (GET /api/v1/document-series/{seriesId})
 */
export function useDocumentSeriesDetail(seriesId: string | undefined) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.documentSeriesDetail(seriesId),
    queryFn: () => organizationService.getDocumentSeriesById(seriesId as string),
    enabled: isAuthenticated && Boolean(seriesId),
    retry: false,
  });
}

/**
 * Hook de todos los expedientes visibles para el trabajador autenticado (GET /api/v1/expedients)
 */
export function useUserExpedients(enabled = true) {
  const { isAuthenticated, session } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.userExpedients(session?.userId),
    queryFn: () => organizationService.getExpedients(),
    enabled: isAuthenticated && enabled,
    retry: false,
  });
}

/**
 * Hook de expedientes reales de un departamento (GET /api/v1/expedients?departmentId={id}&includeSubDepartments={bool})
 */
export function useDepartmentExpedients(
  departmentId: number | null,
  includeSubDepartments = false
) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.expedients(departmentId, includeSubDepartments),
    queryFn: () =>
      organizationService.getExpedients({
        departmentId,
        includeSubDepartments,
      }),
    enabled: isAuthenticated && departmentId !== null && departmentId > 0,
    retry: false,
  });
}

/**
 * Hook de expedientes reales de una serie documental (GET /api/v1/expedients?documentSeriesId={seriesId})
 */
export function useSeriesExpedients(seriesId: string | undefined) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.seriesExpedients(seriesId),
    queryFn: () =>
      organizationService.getExpedients({
        documentSeriesId: seriesId,
      }),
    enabled: isAuthenticated && Boolean(seriesId),
    retry: false,
  });
}

/**
 * Hook de detalle de un expediente por su ID (GET /api/v1/expedients/{expedientId})
 */
export function useExpedientDetail(expedientId: string | undefined) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.expedientDetail(expedientId),
    queryFn: () => organizationService.getExpedientById(expedientId as string),
    enabled: isAuthenticated && Boolean(expedientId),
    retry: false,
  });
}

/**
 * Hook de documentos reales pertenecientes a un expediente (GET /api/v1/documents?expedientId={expedientId})
 */
export function useExpedientDocuments(expedientId: string | undefined) {
  const { isAuthenticated } = useAuth();

  return useQuery({
    queryKey: organizationQueryKeys.expedientDocuments(expedientId),
    queryFn: () =>
      recordDocumentService.getDocuments({
        expedientId: expedientId as string,
      }),
    enabled: isAuthenticated && Boolean(expedientId),
    retry: false,
  });
}
