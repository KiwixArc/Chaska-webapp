import { apiClient } from '../../../core/api/apiClient';
import type {
  AccessPolicyResource,
  AccountResource,
  ArcoRequestResource,
  BusinessProfileResource,
  CreateAccessPolicyRequest,
  CreateArcoRequest,
  CreateBusinessProfileRequest,
  CreateRoleRequest,
  DataPrivacyConsentResource,
  ProvisionAccountRequest,
  RegisterDataPrivacyConsentRequest,
  RoleResource,
  UpdateArcoRequestStatus,
} from '../types/iam.types';

/**
 * Servicio de Gobernanza IAM, Cuentas, Perfiles, Políticas ABAC y Privacidad ARCO (Ley N.º 29733)
 */
export const iamGovernanceService = {
  // 4.3 Gestión de Cuentas Institucionales
  async provisionAccount(payload: ProvisionAccountRequest): Promise<AccountResource> {
    const { data } = await apiClient.post<AccountResource>('/api/v1/accounts', payload, {
      targetSensitivity: 'CONFIDENTIAL',
    });
    return data;
  },

  async getAccountById(accountId: string): Promise<AccountResource> {
    const { data } = await apiClient.get<AccountResource>(
      `/api/v1/accounts/${encodeURIComponent(accountId)}`
    );
    return data;
  },

  async getAccountByDocumentNumber(documentNumber: string): Promise<AccountResource> {
    const { data } = await apiClient.get<AccountResource>(
      `/api/v1/accounts/by-document-number/${encodeURIComponent(documentNumber)}`
    );
    return data;
  },

  // 4.4 Perfiles de Cargo y Roles
  async createBusinessProfile(
    payload: CreateBusinessProfileRequest
  ): Promise<BusinessProfileResource> {
    const { data } = await apiClient.post<BusinessProfileResource>(
      '/api/v1/business-profiles',
      payload
    );
    return data;
  },

  async listBusinessProfiles(): Promise<BusinessProfileResource[]> {
    const { data } = await apiClient.get<BusinessProfileResource[]>('/api/v1/business-profiles');
    return data;
  },

  async getBusinessProfileById(businessProfileId: number): Promise<BusinessProfileResource> {
    const { data } = await apiClient.get<BusinessProfileResource>(
      `/api/v1/business-profiles/${businessProfileId}`
    );
    return data;
  },

  async createRole(payload: CreateRoleRequest): Promise<RoleResource> {
    const { data } = await apiClient.post<RoleResource>('/api/v1/roles', payload);
    return data;
  },

  async listRoles(): Promise<RoleResource[]> {
    const { data } = await apiClient.get<RoleResource[]>('/api/v1/roles');
    return data;
  },

  // 4.5 Políticas de Acceso ABAC Zero Trust
  async createAccessPolicy(payload: CreateAccessPolicyRequest): Promise<AccessPolicyResource> {
    const { data } = await apiClient.post<AccessPolicyResource>(
      '/api/v1/access-policies',
      payload,
      { targetSensitivity: 'RESTRICTED' }
    );
    return data;
  },

  async getAccessPoliciesByRole(roleId: number): Promise<AccessPolicyResource[]> {
    const { data } = await apiClient.get<AccessPolicyResource[]>(
      `/api/v1/access-policies/by-role/${roleId}`
    );
    return data;
  },

  // 4.6 Privacidad y Derechos ARCO - Ley N.º 29733
  async registerConsent(
    payload: RegisterDataPrivacyConsentRequest
  ): Promise<DataPrivacyConsentResource> {
    const { data } = await apiClient.post<DataPrivacyConsentResource>(
      '/api/v1/data-privacy-consents',
      payload
    );
    return data;
  },

  async revokeConsent(consentId: string): Promise<void> {
    await apiClient.delete(`/api/v1/data-privacy-consents/${encodeURIComponent(consentId)}`);
  },

  async listConsentsByUser(userId: string): Promise<DataPrivacyConsentResource[]> {
    const { data } = await apiClient.get<DataPrivacyConsentResource[]>(
      `/api/v1/data-privacy-consents/by-user/${encodeURIComponent(userId)}`
    );
    return data;
  },

  async submitArcoRequest(payload: CreateArcoRequest): Promise<ArcoRequestResource> {
    const { data } = await apiClient.post<ArcoRequestResource>('/api/v1/arco-requests', payload);
    return data;
  },

  async updateArcoRequestStatus(
    requestId: string,
    payload: UpdateArcoRequestStatus
  ): Promise<ArcoRequestResource> {
    const { data } = await apiClient.patch<ArcoRequestResource>(
      `/api/v1/arco-requests/${encodeURIComponent(requestId)}`,
      payload
    );
    return data;
  },

  async listArcoRequestsByUser(userId: string): Promise<ArcoRequestResource[]> {
    const { data } = await apiClient.get<ArcoRequestResource[]>(
      `/api/v1/arco-requests/by-user/${encodeURIComponent(userId)}`
    );
    return data;
  },
};

