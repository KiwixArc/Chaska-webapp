import { apiClient } from '../../../core/api/apiClient';
import { ApiError } from '../../../core/api/apiError';
import {
  enrichBusinessProfileWithPolicies,
  FALLBACK_BUSINESS_PROFILES,
} from '../../../core/auth/policyCatalog';
import { tokenStore } from '../../../core/auth/tokenStore';
import type {
  AccountResource,
  BusinessProfileResource,
  UserAuthorizationProfileResource,
} from '../../iam/types/iam.types';
import type {
  AccountOnboardingInvitationResource,
  CompleteOnboardingInvitationPayload,
  CreateAccountPayload,
  CreateDepartmentPayload,
  CreateExpedientPayload,
  CreateOnboardingInvitationPayload,
  DepartmentResource,
  DocumentSeriesResource,
  ExpedientResource,
  UpdateUserProfilePayload,
  UserResource,
} from '../types/organization.types';

function normalizeUserResource(user: UserResource): UserResource {
  const session = tokenStore.getSession();
  const resolvedDepartments =
    user.departments && user.departments.length > 0
      ? user.departments
      : user.departmentId
        ? [
            {
              departmentId: user.departmentId,
              name: user.departmentName,
              parentDepartmentId: null,
              parentDepartmentName: null,
              isPrimary: true,
            },
          ]
        : [];

  return {
    ...user,
    businessProfileId: user.businessProfileId ?? null,
    businessProfileName:
      user.businessProfileName ??
      (session?.userId === user.userId ? session.businessProfileName : null),
    departments: resolvedDepartments,
  };
}

function normalizeDepartmentResource(department: DepartmentResource): DepartmentResource {
  return {
    ...department,
    subDepartments: department.subDepartments ?? [],
  };
}

/**
 * Servicio REST de Trabajadores, Cuentas, Cargos, Departamentos, Series Documentales y Expedientes
 */
export const organizationService = {
  /**
   * Obtiene el perfil de autorización del trabajador autenticado
   * (GET /api/v1/business-profiles/me/authorization-profile)
   */
  async getAuthorizationProfile(): Promise<UserAuthorizationProfileResource> {
    const { data } = await apiClient.get<UserAuthorizationProfileResource>(
      '/api/v1/business-profiles/me/authorization-profile'
    );
    return data;
  },

  /**
   * Lista todos los cargos institucionales con sus funciones y niveles de acceso
   * (GET /api/v1/business-profiles)
   */
  async getAllBusinessProfiles(): Promise<BusinessProfileResource[]> {
    try {
      const { data } = await apiClient.get<BusinessProfileResource[]>(
        '/api/v1/business-profiles'
      );
      if (Array.isArray(data) && data.length > 0) {
        return data.map(enrichBusinessProfileWithPolicies);
      }
      return FALLBACK_BUSINESS_PROFILES;
    } catch {
      return FALLBACK_BUSINESS_PROFILES;
    }
  },

  /**
   * Obtiene el perfil completo del trabajador autenticado (GET /api/v1/users/me)
   */
  async getCurrentUserProfile(): Promise<UserResource> {
    try {
      const { data } = await apiClient.get<UserResource>('/api/v1/users/me');
      return normalizeUserResource(data);
    } catch (error: unknown) {
      const session = tokenStore.getSession();
      if (
        error instanceof ApiError &&
        (error.status === 404 || error.status === 400) &&
        session?.userId
      ) {
        const { data } = await apiClient.get<UserResource>(
          `/api/v1/users/${encodeURIComponent(session.userId)}`
        );
        return normalizeUserResource(data);
      }
      throw error;
    }
  },

  /**
   * Lista el directorio completo de trabajadores institucionales (GET /api/v1/users)
   */
  async getAllUsers(): Promise<UserResource[]> {
    const { data } = await apiClient.get<UserResource[]>('/api/v1/users');
    return data.map(normalizeUserResource);
  },

  /**
   * Registra un nuevo trabajador y su cuenta de acceso (POST /api/v1/accounts)
   */
  async createAccountAndUser(payload: CreateAccountPayload): Promise<AccountResource> {
    const { data } = await apiClient.post<AccountResource>('/api/v1/accounts', payload);
    return data;
  },

  /**
   * Emite una invitación única con vigencia de 12 horas para que el trabajador defina su usuario y contraseña
   * (POST /api/v1/accounts/onboarding-invitations)
   */
  async createOnboardingInvitation(
    payload: CreateOnboardingInvitationPayload
  ): Promise<AccountOnboardingInvitationResource> {
    const { data } = await apiClient.post<AccountOnboardingInvitationResource>(
      '/api/v1/accounts/onboarding-invitations',
      payload
    );
    return data;
  },

  /**
   * Lista las invitaciones de activación generadas por RR.HH. (GET /api/v1/accounts/onboarding-invitations)
   */
  async listOnboardingInvitations(): Promise<AccountOnboardingInvitationResource[]> {
    const { data } = await apiClient.get<AccountOnboardingInvitationResource[]>(
      '/api/v1/accounts/onboarding-invitations'
    );
    return Array.isArray(data) ? data : [];
  },

  /**
   * Consulta pública de datos precargados para un enlace de activación de 12 horas
   * (GET /api/v1/accounts/onboarding-invitations/{token})
   */
  async getOnboardingInvitationByToken(
    token: string
  ): Promise<AccountOnboardingInvitationResource> {
    const { data } = await apiClient.get<AccountOnboardingInvitationResource>(
      `/api/v1/accounts/onboarding-invitations/${encodeURIComponent(token)}`
    );
    return data;
  },

  /**
   * Completa el registro del nuevo trabajador definiendo usuario, contraseña y consentimiento ARCO (Ley N.º 29733)
   * dentro de las 12 horas (POST /api/v1/accounts/onboarding-invitations/{token}/complete)
   */
  async completeOnboardingInvitation(
    token: string,
    payload: CompleteOnboardingInvitationPayload
  ): Promise<AccountResource> {
    const { data } = await apiClient.post<AccountResource>(
      `/api/v1/accounts/onboarding-invitations/${encodeURIComponent(token)}/complete`,
      payload
    );
    return data;
  },

  /**
   * Actualiza los datos personales e institucionales de un trabajador (PUT /api/v1/users/{userId}/profile)
   */
  async updateUserProfile(
    userId: string,
    payload: UpdateUserProfilePayload
  ): Promise<UserResource> {
    const { data } = await apiClient.put<UserResource>(
      `/api/v1/users/${encodeURIComponent(userId)}/profile`,
      payload
    );
    return normalizeUserResource(data);
  },

  /**
   * Reasigna el departamento principal de un trabajador (PATCH /api/v1/users/{userId}/department)
   */
  async assignPrimaryDepartment(
    userId: string,
    departmentId: number
  ): Promise<UserResource> {
    const { data } = await apiClient.patch<UserResource>(
      `/api/v1/users/${encodeURIComponent(userId)}/department`,
      { departmentId }
    );
    return normalizeUserResource(data);
  },

  /**
   * Asigna un departamento secundario adicional al trabajador (POST /api/v1/users/{userId}/departments)
   */
  async addSecondaryDepartment(
    userId: string,
    departmentId: number
  ): Promise<UserResource> {
    const { data } = await apiClient.post<UserResource>(
      `/api/v1/users/${encodeURIComponent(userId)}/departments`,
      { departmentId }
    );
    return normalizeUserResource(data);
  },

  /**
   * Desvincula un departamento secundario del trabajador (DELETE /api/v1/users/{userId}/departments/{departmentId})
   */
  async removeSecondaryDepartment(
    userId: string,
    departmentId: number
  ): Promise<UserResource> {
    const { data } = await apiClient.delete<UserResource>(
      `/api/v1/users/${encodeURIComponent(userId)}/departments/${departmentId}`
    );
    return normalizeUserResource(data);
  },

  /**
   * Actualiza el Cargo Institucional de una cuenta (PATCH /api/v1/accounts/{accountId}/business-profile)
   */
  async updateAccountBusinessProfile(
    accountId: string,
    businessProfileId: number
  ): Promise<AccountResource> {
    const { data } = await apiClient.patch<AccountResource>(
      `/api/v1/accounts/${encodeURIComponent(accountId)}/business-profile`,
      { businessProfileId }
    );
    return data;
  },

  /**
   * Activa o desactiva el estado de una cuenta (PATCH /api/v1/accounts/{accountId}/status)
   */
  async updateAccountStatus(
    accountId: string,
    isActive: boolean
  ): Promise<AccountResource> {
    const { data } = await apiClient.patch<AccountResource>(
      `/api/v1/accounts/${encodeURIComponent(accountId)}/status`,
      { isActive, active: isActive }
    );
    return data;
  },

  /**
   * Obtiene los departamentos asignados al trabajador autenticado (GET /api/v1/departments/me)
   */
  async getMyDepartments(): Promise<DepartmentResource[]> {
    try {
      const { data } = await apiClient.get<DepartmentResource[]>('/api/v1/departments/me');
      return data.map(normalizeDepartmentResource);
    } catch (error: unknown) {
      const session = tokenStore.getSession();
      if (
        error instanceof ApiError &&
        (error.status === 404 || error.status === 400) &&
        session?.departmentId
      ) {
        const dept = await organizationService.getDepartmentById(session.departmentId);
        return [dept];
      }
      throw error;
    }
  },

  /**
   * Lista todos los departamentos institucionales (GET /api/v1/departments)
   */
  async listDepartments(): Promise<DepartmentResource[]> {
    const { data } = await apiClient.get<DepartmentResource[]>('/api/v1/departments');
    return data.map(normalizeDepartmentResource);
  },

  /**
   * Obtiene el detalle de un departamento por su ID (GET /api/v1/departments/{departmentId})
   */
  async getDepartmentById(departmentId: number): Promise<DepartmentResource> {
    const { data } = await apiClient.get<DepartmentResource>(
      `/api/v1/departments/${departmentId}`
    );
    return normalizeDepartmentResource(data);
  },

  /**
   * Crea un nuevo departamento institucional (POST /api/v1/departments)
   */
  async createDepartment(payload: CreateDepartmentPayload): Promise<DepartmentResource> {
    const { data } = await apiClient.post<DepartmentResource>(
      '/api/v1/departments',
      payload
    );
    return normalizeDepartmentResource(data);
  },

  /**
   * Vincula un sub-departamento hijo a un departamento padre (POST /api/v1/departments/{departmentId}/sub-departments)
   */
  async addSubDepartment(
    parentDepartmentId: number,
    subDepartmentId: number
  ): Promise<DepartmentResource> {
    const { data } = await apiClient.post<DepartmentResource>(
      `/api/v1/departments/${parentDepartmentId}/sub-departments`,
      { subDepartmentId }
    );
    return normalizeDepartmentResource(data);
  },

  /**
   * Lista los trabajadores asignados a un departamento (GET /api/v1/users/by-department/{departmentId})
   */
  async getDepartmentCollaborators(departmentId: number): Promise<UserResource[]> {
    const { data } = await apiClient.get<UserResource[]>(
      `/api/v1/users/by-department/${departmentId}`
    );
    return data.map(normalizeUserResource);
  },

  /**
   * Lista las series documentales visibles (GET /api/v1/document-series)
   */
  async getDocumentSeries(
    departmentId?: number | null,
    includeSubDepartments = false
  ): Promise<DocumentSeriesResource[]> {
    const params: Record<string, string | number | boolean> = {};
    if (departmentId) {
      params.departmentId = departmentId;
      if (includeSubDepartments) {
        params.includeSubDepartments = true;
      }
    }
    const { data } = await apiClient.get<DocumentSeriesResource[]>(
      '/api/v1/document-series',
      { params: Object.keys(params).length > 0 ? params : undefined }
    );
    return Array.isArray(data) ? data : [];
  },

  /**
   * Obtiene el detalle de una serie documental por su ID (GET /api/v1/document-series/{seriesId})
   */
  async getDocumentSeriesById(seriesId: string): Promise<DocumentSeriesResource> {
    const { data } = await apiClient.get<DocumentSeriesResource>(
      `/api/v1/document-series/${encodeURIComponent(seriesId)}`
    );
    return data;
  },

  /**
   * Lista los expedientes registrados (GET /api/v1/expedients)
   */
  async getExpedients(filters?: {
    departmentId?: number | null;
    documentSeriesId?: string | null;
    includeSubDepartments?: boolean;
  }): Promise<ExpedientResource[]> {
    const params: Record<string, string | number | boolean> = {};
    if (filters?.departmentId) {
      params.departmentId = filters.departmentId;
      if (filters.includeSubDepartments) {
        params.includeSubDepartments = true;
      }
    }
    if (filters?.documentSeriesId) {
      params.documentSeriesId = filters.documentSeriesId;
    }

    const { data } = await apiClient.get<ExpedientResource[]>('/api/v1/expedients', {
      params: Object.keys(params).length > 0 ? params : undefined,
    });
    return Array.isArray(data) ? data : [];
  },

  /**
   * Obtiene el detalle de un expediente por su ID (GET /api/v1/expedients/{expedientId})
   */
  async getExpedientById(expedientId: string): Promise<ExpedientResource> {
    const { data } = await apiClient.get<ExpedientResource>(
      `/api/v1/expedients/${encodeURIComponent(expedientId)}`
    );
    return data;
  },

  /**
   * Crea un nuevo expediente en el departamento (POST /api/v1/expedients)
   */
  async createExpedient(payload: CreateExpedientPayload): Promise<ExpedientResource> {
    const { data } = await apiClient.post<ExpedientResource>(
      '/api/v1/expedients',
      payload
    );
    return data;
  },

  /**
   * Cierra un expediente abierto (PATCH /api/v1/expedients/{expedientId}/close)
   */
  async closeExpedient(expedientId: string): Promise<ExpedientResource> {
    const { data } = await apiClient.patch<ExpedientResource>(
      `/api/v1/expedients/${encodeURIComponent(expedientId)}/close`
    );
    return data;
  },
};
