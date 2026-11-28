/**
 * Contratos de datos y DTOs del Módulo IAM (Identity & Access Management)
 * Basado en IAM_FRONTEND_GUIDELINES.md
 */
import type { SignedIntentEnvelope } from '../../../core/hardware/killAgent.types';

export type RoleType =
  | 'ADMINISTRATOR'
  | 'CREATOR'
  | 'REVIEWER'
  | 'SIGNER'
  | 'AUDITOR';

export type SystemPermission =
  | 'ACCOUNTS_CREATE'
  | 'ACCOUNTS_READ'
  | 'USERS_READ'
  | 'USERS_SEARCH'
  | 'USERS_UPDATE'
  | 'ORGANIZATIONS_MANAGE'
  | 'DOCUMENTS_CREATE'
  | 'DOCUMENTS_REVIEW'
  | 'DOCUMENTS_SIGN'
  | 'SECURITY_READ'
  | 'SECURITY_MANAGE'
  | 'AUDIT_READ'
  | 'AUDIT_VERIFY'
  | 'AUDIT_MANAGE'
  | 'accounts:create'
  | 'accounts:read'
  | 'users:read'
  | 'users:search'
  | 'users:update'
  | 'organizations:manage'
  | 'documents:create'
  | 'documents:review'
  | 'documents:sign'
  | 'security:read'
  | 'security:manage'
  | 'audit:read'
  | 'audit:verify'
  | 'audit:manage';

export type ResourceSensitivity =
  | 'PUBLIC'
  | 'INTERNAL'
  | 'CONFIDENTIAL'
  | 'RESTRICTED';

export type ConfidentialityLevel = ResourceSensitivity;

/**
 * Estructura estándar de error sanitizado del backend (ErrorResponseResource)
 */
export interface ErrorResponseResource {
  status: number;
  userMessage: string;
  timestamp: string;
  details?: Record<string, string>;
}

/**
 * Fase 1: Solicitud de Desafío Criptográfico (POST /api/v1/authentication/challenges)
 */
export interface IssueChallengeRequest {
  username: string;
  password: string;
}

export interface ChallengeResource {
  challengeId: string;
  username: string;
  nonce: string;
  expiresAt: string;
  signingIntent?: SignedIntentEnvelope | null;
}

/**
 * Fase 2: Inicio de Sesión con Criptograma DNIe 3.0 (POST /api/v1/authentication/sign-in)
 */
export interface SignInWithDnieRequest {
  nonce: string;
  signedNonce: string;
  clientCertificatePem: string;
  wsConnectionId: string;
  readerName?: string | null;
}

export interface AuthenticatedSessionResource {
  accountId: string;
  userId: string;
  username: string;
  documentNumber: string;
  fullName: string;
  email: string;
  departmentId: number;
  businessProfileName: string;
  activeRoles: RoleType[];
  activePermissions: SystemPermission[];
  hardwareTokenSessionId: string;
  wsConnectionId: string;
  readerName?: string | null;
  clientIpAddress?: string | null;
  tokenType: 'Bearer';
  accessToken: string;
  expiresIn: number;
  lastLogin: string;
  authenticatedAt: string;
}

/**
 * Revalidación de Hardware en Sesión Activa (/api/v1/authentication/reauth-challenges & /reauth-verify)
 */
export interface VerifyHardwareReauthRequest {
  nonce: string;
  signedNonce: string;
  clientCertificatePem: string;
  hardwareTokenSessionId: string;
}

export interface HardwareReauthVerificationResource {
  verified: boolean;
  documentNumber: string;
  hardwareTokenSessionId: string;
  verifiedAt: string;
}

/**
 * Telemetría de Tarjeta Inteligente (/api/v1/hardware-token-sessions)
 */
export interface OpenHardwareTokenSessionRequest {
  accountId: string;
  wsConnectionId: string;
  isCardInserted: boolean;
  readerName?: string | null;
}

export interface HardwareTokenSessionResource {
  sessionId: string;
  accountId: string;
  wsConnectionId: string;
  readerName?: string | null;
  isCardInserted: boolean;
  lastHeartbeat: string;
  createdAt: string;
}

/**
 * Gestión de Cuentas Institucionales (/api/v1/accounts)
 */
export interface ProvisionAccountRequest {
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

export interface AccountResource {
  accountId: string;
  userId: string;
  username: string;
  documentNumber: string;
  fullName?: string;
  firstNames?: string;
  lastNames?: string;
  email: string;
  departmentId: number;
  businessProfileId: number;
  businessProfileName?: string;
  isActive?: boolean;
  active?: boolean;
  lastLogin?: string | null;
}

/**
 * Perfiles de Cargo y Roles (/api/v1/business-profiles y /api/v1/roles)
 */
export interface CreateBusinessProfileRequest {
  businessProfileName: string;
  description: string;
  roleIds: number[];
}

export interface BusinessProfileResource {
  businessProfileId: number;
  businessProfileName: string;
  description: string;
  departmentId?: number | null;
  departmentName?: string | null;
  roles: RoleResource[];
}

export interface CreateRoleRequest {
  roleName: string;
  roleType: RoleType;
  description: string;
  permissions: SystemPermission[];
}

export interface RoleResource {
  roleId: number;
  roleName: string;
  roleType: RoleType;
  description: string;
  permissions: SystemPermission[];
  accessPolicies?: AccessPolicyResource[];
}

/**
 * Políticas de Acceso ABAC (/api/v1/access-policies)
 */
export interface CreateAccessPolicyRequest {
  roleId: number;
  resourceSensitivity: ConfidentialityLevel;
  description: string;
  requiresPinReauth: boolean;
}

export interface AccessPolicyResource extends CreateAccessPolicyRequest {
  policyId: string | number;
}

/**
 * Perfil Unificado de Autorización RBAC + ABAC (GET /api/v1/business-profiles/me/authorization-profile)
 */
export interface UserAuthorizationProfileResource {
  accountId: string;
  userId: string;
  username: string;
  businessProfileId: number;
  businessProfileName: string;
  businessProfileDescription: string;
  hasFullSecurityClearance: boolean;
  maxConfidentialityLevel: ConfidentialityLevel;
  allowedConfidentialityLevels: ConfidentialityLevel[];
  pinReauthRequiredLevels: ConfidentialityLevel[];
  effectiveRoles: RoleType[];
  effectivePermissions: SystemPermission[];
  assignedDepartmentIds: number[];
  roleScopedDepartmentIds: number[];
  unrestrictedDepartmentAccess: boolean;
  roles: RoleResource[];
}

/**
 * Privacidad y Derechos ARCO - Ley N.º 29733
 */
export type ConsentType =
  | 'TERMS_AND_CONDITIONS'
  | 'DATA_PROCESSING_NGO'
  | 'COMMERCIAL_NOTIFICATIONS';

export interface RegisterDataPrivacyConsentRequest {
  userId: string;
  consentType: ConsentType;
  ipAddress: string;
}

export interface DataPrivacyConsentResource extends RegisterDataPrivacyConsentRequest {
  consentId: string;
  grantedAt: string;
}

export type ArcoRequestType =
  | 'ACCESS'
  | 'RECTIFICATION'
  | 'CANCELLATION'
  | 'OPPOSITION';

export type ArcoRequestStatus =
  | 'RECEIVED'
  | 'IN_REVIEW'
  | 'RESOLVED'
  | 'REJECTED';

export interface CreateArcoRequest {
  userId: string;
  requestType: ArcoRequestType;
  requestJustification: string;
}

export interface UpdateArcoRequestStatus {
  newStatus: ArcoRequestStatus;
  resolutionNotes: string;
}

export interface ArcoRequestResource {
  requestId: string;
  userId: string;
  requestType: ArcoRequestType;
  requestJustification: string;
  status: ArcoRequestStatus;
  resolutionNotes?: string;
  createdAt: string;
  updatedAt?: string;
}

