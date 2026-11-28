/**
 * Contratos de datos y DTOs del Módulo Organizacional (Users & Departments)
 * Sincronizados con /api/v1/users y /api/v1/departments del Backend Ch'asca
 */

export interface UserDepartmentSummaryResource {
  departmentId: number;
  name: string;
  parentDepartmentId: number | null;
  parentDepartmentName: string | null;
  isPrimary: boolean;
}

export interface UserResource {
  userId: string;
  accountId: string;
  username: string;
  documentNumber: string;
  isActive: boolean;
  firstNames: string;
  lastNames: string;
  fullName: string;
  age: string;
  gender: string;
  email: string;
  departmentId: number;
  departmentName: string;
  organizationId: string | null;
  organizationName: string | null;
  businessProfileId?: number | null;
  businessProfileName?: string | null;
  departments?: UserDepartmentSummaryResource[];
  createdAt: string;
  updatedAt: string;
}

export interface SubDepartmentSummaryResource {
  departmentId: number;
  name: string;
}

export interface DepartmentResource {
  departmentId: number;
  name: string;
  parentDepartmentId: number | null;
  parentDepartmentName: string | null;
  subDepartments: SubDepartmentSummaryResource[];
}

export interface CreateAccountPayload {
  username: string;
  documentNumber: string;
  password: string;
  businessProfileId: number;
  firstNames: string;
  lastNames: string;
  age: string;
  gender: string;
  email: string;
  departmentId: number;
}

export type OnboardingInvitationStatus = 'PENDING' | 'CONSUMED' | 'EXPIRED' | 'REVOKED';

export interface CreateOnboardingInvitationPayload {
  documentNumber: string;
  businessProfileId: number;
  firstNames: string;
  lastNames: string;
  age: string;
  gender: string;
  email: string;
  departmentId: number;
  secondaryDepartmentIds?: number[];
}

export interface CompleteOnboardingInvitationPayload {
  username: string;
  password: string;
  acceptedDataPrivacyConsent: boolean;
  consentVersion: string;
}

export interface AccountOnboardingInvitationResource {
  invitationId: string;
  token: string;
  onboardingPath: string;
  documentNumber: string;
  firstNames: string;
  lastNames: string;
  fullName: string;
  age: string;
  gender: string;
  email: string;
  businessProfileId: number;
  businessProfileName: string;
  departmentId: number;
  departmentName: string;
  secondaryDepartmentIds: number[];
  createdAt: string;
  expiresAt: string;
  consumedAt?: string | null;
  status: OnboardingInvitationStatus;
  valid: boolean;
  provisionedAccountId?: string | null;
}

export interface UpdateUserProfilePayload {
  firstNames: string;
  lastNames: string;
  age: string;
  gender: string;
  email: string;
}

export interface CreateDepartmentPayload {
  name: string;
  parentDepartmentId?: number | null;
}

export interface DocumentSeriesResource {
  documentSeriesId: string;
  seriesCode: string;
  name: string;
  description: string;
  documentaryValue: string;
  retentionYears: number;
  departmentId: number;
  departmentName: string;
  associatedExpedientsCount: number;
}

export interface ExpedientResource {
  expedientId: string;
  code: string;
  title: string;
  description: string;
  status: 'OPEN' | 'FINISHED';
  confidentialityLevel: 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'RESTRICTED';
  retentionExpiryDate: string;
  documentSeriesId: string;
  seriesCode: string;
  seriesName: string;
  departmentId: number;
  departmentName: string;
  documentsCount: number;
  createdAt: string;
}

export interface CreateExpedientPayload {
  documentSeriesId: string;
  code?: string;
  title: string;
  description: string;
  confidentialityLevel?: 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'RESTRICTED';
}


