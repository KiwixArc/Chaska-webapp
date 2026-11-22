import type {
  AuthenticatedSessionResource,
  RoleType,
  SystemPermission,
} from '../../features/iam/types/iam.types';
import type {
  DepartmentResource,
  UserResource,
} from '../../features/organization/types/organization.types';

const ROLE_LABELS_ES: Record<RoleType, string> = {
  ADMINISTRATOR: 'ADMINISTRADOR',
  CREATOR: 'CREADOR',
  REVIEWER: 'REVISOR',
  SIGNER: 'FIRMANTE',
  AUDITOR: 'AUDITOR',
};

export function getUserInitials(fullName: string | undefined | null): string {
  if (!fullName || !fullName.trim()) {
    return 'CH';
  }
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

export function getPrimaryRoleLabel(roles: RoleType[] | undefined): string {
  if (!roles || roles.length === 0) {
    return 'TRABAJADOR';
  }
  if (roles.includes('SIGNER')) return ROLE_LABELS_ES.SIGNER;
  if (roles.includes('ADMINISTRATOR')) return ROLE_LABELS_ES.ADMINISTRATOR;
  if (roles.includes('AUDITOR')) return ROLE_LABELS_ES.AUDITOR;
  if (roles.includes('REVIEWER')) return ROLE_LABELS_ES.REVIEWER;
  return ROLE_LABELS_ES[roles[0]] || roles[0];
}

export function resolvePrimaryDepartmentId(
  userProfile: UserResource | undefined,
  myDepartments: DepartmentResource[] | undefined,
  session: AuthenticatedSessionResource | null
): number | null {
  const primarySummary = userProfile?.departments?.find((d) => d.isPrimary);
  if (primarySummary?.departmentId) {
    return primarySummary.departmentId;
  }
  if (userProfile?.departmentId) {
    return userProfile.departmentId;
  }
  if (myDepartments && myDepartments.length > 0) {
    return myDepartments[0].departmentId;
  }
  return session?.departmentId ?? null;
}

export function resolveAbacClearanceLabel(
  hasPermission: (permission: SystemPermission) => boolean
): { scope: string; levelBadge: string } {
  if (
    hasPermission('SECURITY_MANAGE') ||
    hasPermission('DOCUMENTS_SIGN') ||
    hasPermission('AUDIT_READ')
  ) {
    return { scope: 'Institucional', levelBadge: 'Nivel: Restringido' };
  }
  if (hasPermission('DOCUMENTS_REVIEW') || hasPermission('USERS_UPDATE')) {
    return { scope: 'Departamental', levelBadge: 'Nivel: Confidencial' };
  }
  return { scope: 'Operativo', levelBadge: 'Nivel: Interno' };
}
