import { useCallback, useMemo } from 'react';
import type {
  ConfidentialityLevel,
  RoleResource,
  RoleType,
  SystemPermission,
  UserAuthorizationProfileResource,
} from '../../features/iam/types/iam.types';
import {
  useAuthorizationProfileQuery,
  useCurrentUserProfile,
  useMyDepartments,
} from '../../features/organization/hooks/useOrganizationQueries';
import { useAuth } from './AuthProvider';
import {
  computeScopedDepartmentIds,
  CONFIDENTIALITY_META,
  CONFIDENTIALITY_ORDINAL,
  inferAuthorizationProfile,
  normalizePermissionKey,
} from './policyCatalog';

/**
 * Resultado de la evaluación ABAC/RBAC sobre un documento específico para el trabajador autenticado.
 */
export interface DocumentCapabilitiesEvaluation {
  canView: boolean;
  canDownload: boolean;
  canEditDraft: boolean;
  canReview: boolean;
  canSign: boolean;
  requiresPinReauth: boolean;
  primaryActionLabel: string;
  restrictionReason: string | null;
}

/**
 * Motor unificado de políticas de autorización RBAC + ABAC expuesto en el frontend.
 * Combina permisos atómicos (`SystemPermission`), roles (`RoleType`), jerarquía departamental
 * y niveles de confidencialidad permitidos con soporte de Step-Up PIN.
 */
export interface AuthorizationPolicyEngine {
  profile: UserAuthorizationProfileResource | null;
  isLoadingProfile: boolean;
  businessProfileId: number;
  businessProfileName: string;
  businessProfileDescription: string;
  roles: RoleResource[];
  effectiveRoles: RoleType[];
  effectivePermissions: SystemPermission[];
  hasRole: (role: RoleType) => boolean;
  hasPermission: (permission: SystemPermission) => boolean;
  hasAnyPermission: (permissions: SystemPermission[]) => boolean;
  // Capacidades del Cargo
  canCreateDocuments: boolean;
  canReviewDocuments: boolean;
  canSignDocuments: boolean;
  canReadUsers: boolean;
  canUpdateUsers: boolean;
  canCreateAccounts: boolean;
  canManageOrganizations: boolean;
  canReadSecurity: boolean;
  canReadAudit: boolean;
  // Evaluadores de Nivel de Acceso y Departamento
  hasFullSecurityClearance: boolean;
  maxConfidentialityLevel: ConfidentialityLevel;
  allowedConfidentialityLevels: ConfidentialityLevel[];
  pinReauthRequiredLevels: ConfidentialityLevel[];
  requiresPinStepUp: boolean;
  assignedDepartmentIds: number[];
  roleScopedDepartmentIds: number[];
  unrestrictedDepartmentAccess: boolean;
  canAccessConfidentiality: (level: ConfidentialityLevel) => boolean;
  requiresPinReauthFor: (level: ConfidentialityLevel) => boolean;
  canAccessDepartment: (departmentId: number) => boolean;
  getDocumentCapabilities: (doc: {
    confidentiality: ConfidentialityLevel;
    status: string;
    departmentId?: number;
    requiresDnieSignature?: boolean;
  }) => DocumentCapabilitiesEvaluation;
}

/**
 * Hook de evaluación de políticas de autorización RBAC/ABAC en el cliente React.
 *
 * Resuelve el perfil efectivo desde `GET /api/v1/business-profiles/me/authorization-profile` o,
 * como respaldo inicial, infiere las capacidades a partir de la sesión JWT y departamentos asignados.
 * Expone banderas booleanas de capacidad (documentos, usuarios, cuentas, organización, seguridad, auditoría)
 * y evaluadores dinámicos (`canAccessConfidentiality`, `canAccessDepartment`, `getDocumentCapabilities`).
 */
export function useAuthorizationPolicy(): AuthorizationPolicyEngine {
  const { session } = useAuth();
  const { data: currentUser } = useCurrentUserProfile();
  const { data: myDepartments = [] } = useMyDepartments();
  const { data: backendProfile, isLoading: isLoadingProfile } =
    useAuthorizationProfileQuery();

  const resolvedProfile = useMemo<UserAuthorizationProfileResource | null>(() => {
    if (backendProfile) {
      return backendProfile;
    }
    return inferAuthorizationProfile({
      session,
      currentUser,
      myDepartments,
    });
  }, [backendProfile, session, currentUser, myDepartments]);

  const effectiveRoles = useMemo<RoleType[]>(
    () => resolvedProfile?.effectiveRoles ?? session?.activeRoles ?? [],
    [resolvedProfile, session]
  );

  const effectivePermissions = useMemo<SystemPermission[]>(
    () => resolvedProfile?.effectivePermissions ?? session?.activePermissions ?? [],
    [resolvedProfile, session]
  );

  const normalizedPermissionsSet = useMemo(() => {
    const set = new Set<string>();
    for (const perm of effectivePermissions) {
      set.add(normalizePermissionKey(perm));
    }
    return set;
  }, [effectivePermissions]);

  const hasRole = useCallback(
    (role: RoleType): boolean => effectiveRoles.includes(role),
    [effectiveRoles]
  );

  const hasPermission = useCallback(
    (permission: SystemPermission): boolean =>
      normalizedPermissionsSet.has(normalizePermissionKey(permission)),
    [normalizedPermissionsSet]
  );

  const hasAnyPermission = useCallback(
    (permissions: SystemPermission[]): boolean =>
      permissions.some((p) => normalizedPermissionsSet.has(normalizePermissionKey(p))),
    [normalizedPermissionsSet]
  );

  // Capacidades del Cargo
  const canCreateDocuments = hasPermission('DOCUMENTS_CREATE');
  const canReviewDocuments = hasPermission('DOCUMENTS_REVIEW');
  const canSignDocuments = hasPermission('DOCUMENTS_SIGN');
  const canReadUsers = hasAnyPermission(['USERS_READ', 'USERS_SEARCH']);
  const canUpdateUsers = hasPermission('USERS_UPDATE');
  const canCreateAccounts = hasPermission('ACCOUNTS_CREATE');
  const canManageOrganizations = hasPermission('ORGANIZATIONS_MANAGE');
  const canReadSecurity = hasAnyPermission(['SECURITY_READ', 'SECURITY_MANAGE']);
  const canReadAudit = hasAnyPermission(['AUDIT_READ', 'AUDIT_VERIFY', 'AUDIT_MANAGE']);

  const hasFullSecurityClearance = Boolean(hasPermission('SECURITY_MANAGE'));

  const maxConfidentialityLevel: ConfidentialityLevel =
    resolvedProfile?.maxConfidentialityLevel ?? 'INTERNAL';

  const allowedConfidentialityLevels: ConfidentialityLevel[] = useMemo(
    () =>
      resolvedProfile?.allowedConfidentialityLevels ?? ['PUBLIC', 'INTERNAL'],
    [resolvedProfile]
  );

  const pinReauthRequiredLevels: ConfidentialityLevel[] = useMemo(
    () => resolvedProfile?.pinReauthRequiredLevels ?? [],
    [resolvedProfile]
  );

  const requiresPinStepUp = pinReauthRequiredLevels.length > 0;

  // Departamentos asignados + sub-departamentos directos (NUNCA incluye parentDepartmentId como General Administration)
  const assignedDepartmentIds = useMemo(
    () =>
      computeScopedDepartmentIds({
        session,
        currentUser,
        myDepartments,
      }),
    [session, currentUser, myDepartments]
  );

  const roleScopedDepartmentIds = assignedDepartmentIds;

  // Solo quienes administran plataforma/organización o auditan tienen acceso transversal a todos los departamentos
  const unrestrictedDepartmentAccess = Boolean(
    hasFullSecurityClearance ||
      hasPermission('ORGANIZATIONS_MANAGE') ||
      hasPermission('AUDIT_READ')
  );

  const canAccessConfidentiality = useCallback(
    (level: ConfidentialityLevel): boolean => {
      if (hasFullSecurityClearance) return true;
      return (
        CONFIDENTIALITY_ORDINAL[level] <=
        CONFIDENTIALITY_ORDINAL[maxConfidentialityLevel]
      );
    },
    [hasFullSecurityClearance, maxConfidentialityLevel]
  );

  const requiresPinReauthFor = useCallback(
    (level: ConfidentialityLevel): boolean => {
      return pinReauthRequiredLevels.includes(level) || level === 'RESTRICTED';
    },
    [pinReauthRequiredLevels]
  );

  const canAccessDepartment = useCallback(
    (departmentId: number): boolean => {
      if (hasFullSecurityClearance || unrestrictedDepartmentAccess) return true;
      return assignedDepartmentIds.includes(departmentId);
    },
    [hasFullSecurityClearance, unrestrictedDepartmentAccess, assignedDepartmentIds]
  );

  const getDocumentCapabilities = useCallback(
    (doc: {
      confidentiality: ConfidentialityLevel;
      status: string;
      departmentId?: number;
      requiresDnieSignature?: boolean;
    }): DocumentCapabilitiesEvaluation => {
      const allowedBySensitivity = canAccessConfidentiality(doc.confidentiality);
      const allowedByDept =
        doc.departmentId === undefined || canAccessDepartment(doc.departmentId);

      // Si el trabajador tiene nivel INTERNAL (o superior) y pertenece al departamento general o sub-departamento,
      // puede ver documentos PUBLIC e INTERNAL de su departamento y sub-departamentos.
      const canView = allowedBySensitivity && allowedByDept;
      const canDownload = canView;

      const canEditDraft =
        canView &&
        canCreateDocuments &&
        (doc.status === 'DRAFT' || doc.status === 'IN_REVIEW');

      const canReview =
        canView &&
        canReviewDocuments &&
        (doc.status === 'IN_REVIEW' || doc.status === 'PENDING_SIGNATURE');

      const canSign =
        canView &&
        canSignDocuments &&
        doc.status === 'PENDING_SIGNATURE' &&
        (doc.requiresDnieSignature ?? true);

      const requiresPinReauth =
        requiresPinReauthFor(doc.confidentiality) ||
        (doc.status === 'PENDING_SIGNATURE' && Boolean(doc.requiresDnieSignature));

      let restrictionReason: string | null = null;
      if (!allowedBySensitivity) {
        const docLevelLabel = CONFIDENTIALITY_META[doc.confidentiality].label;
        const maxLevelLabel = CONFIDENTIALITY_META[maxConfidentialityLevel].label;
        restrictionReason = `Los permisos de su cargo (${
          resolvedProfile?.businessProfileName || 'actual'
        }) autorizan consultar documentos hasta el nivel ${maxLevelLabel}. Este documento es de nivel ${docLevelLabel}.`;
      } else if (!allowedByDept) {
        restrictionReason =
          'Su cargo no tiene acceso al departamento al que pertenece este documento.';
      }

      let primaryActionLabel: string;
      if (!canView) {
        primaryActionLabel = 'Acceso Restringido';
      } else if (canSign) {
        primaryActionLabel = 'Revisar y Firmar';
      } else if (canReview && doc.status === 'IN_REVIEW') {
        primaryActionLabel = 'Visar / Revisar';
      } else if (canEditDraft) {
        primaryActionLabel = 'Gestionar Borrador';
      } else {
        primaryActionLabel = 'Ver Detalle';
      }

      return {
        canView,
        canDownload,
        canEditDraft,
        canReview,
        canSign,
        requiresPinReauth,
        primaryActionLabel,
        restrictionReason,
      };
    },
    [
      canAccessConfidentiality,
      canAccessDepartment,
      canCreateDocuments,
      canReviewDocuments,
      canSignDocuments,
      requiresPinReauthFor,
      maxConfidentialityLevel,
      resolvedProfile?.businessProfileName,
    ]
  );

  return useMemo<AuthorizationPolicyEngine>(
    () => ({
      profile: resolvedProfile,
      isLoadingProfile,
      businessProfileId: resolvedProfile?.businessProfileId ?? 1,
      businessProfileName:
        resolvedProfile?.businessProfileName ||
        currentUser?.businessProfileName ||
        session?.businessProfileName ||
        'Trabajador Institucional',
      businessProfileDescription:
        resolvedProfile?.businessProfileDescription ||
        'Cargo institucional con permisos asignados por departamento.',
      roles: resolvedProfile?.roles ?? [],
      effectiveRoles,
      effectivePermissions,
      hasRole,
      hasPermission,
      hasAnyPermission,
      canCreateDocuments,
      canReviewDocuments,
      canSignDocuments,
      canReadUsers,
      canUpdateUsers,
      canCreateAccounts,
      canManageOrganizations,
      canReadSecurity,
      canReadAudit,
      hasFullSecurityClearance,
      maxConfidentialityLevel,
      allowedConfidentialityLevels,
      pinReauthRequiredLevels,
      requiresPinStepUp,
      assignedDepartmentIds,
      roleScopedDepartmentIds,
      unrestrictedDepartmentAccess,
      canAccessConfidentiality,
      requiresPinReauthFor,
      canAccessDepartment,
      getDocumentCapabilities,
    }),
    [
      resolvedProfile,
      isLoadingProfile,
      currentUser?.businessProfileName,
      session?.businessProfileName,
      effectiveRoles,
      effectivePermissions,
      hasRole,
      hasPermission,
      hasAnyPermission,
      canCreateDocuments,
      canReviewDocuments,
      canSignDocuments,
      canReadUsers,
      canUpdateUsers,
      canCreateAccounts,
      canManageOrganizations,
      canReadSecurity,
      canReadAudit,
      hasFullSecurityClearance,
      maxConfidentialityLevel,
      allowedConfidentialityLevels,
      pinReauthRequiredLevels,
      requiresPinStepUp,
      assignedDepartmentIds,
      roleScopedDepartmentIds,
      unrestrictedDepartmentAccess,
      canAccessConfidentiality,
      requiresPinReauthFor,
      canAccessDepartment,
      getDocumentCapabilities,
    ]
  );
}
