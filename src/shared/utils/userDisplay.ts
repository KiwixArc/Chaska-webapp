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

/**
 * Genera las iniciales (máximo 2 caracteres en mayúscula) a partir de nombres/apellidos
 * o del nombre completo del usuario.
 */
export function getUserInitials(
  fullName: string | undefined | null,
  firstNames?: string | null,
  lastNames?: string | null
): string {
  const trimmedFirst = firstNames?.trim() ?? '';
  const trimmedLast = lastNames?.trim() ?? '';
  if (trimmedFirst && trimmedLast) {
    return `${trimmedFirst[0] ?? ''}${trimmedLast[0] ?? ''}`.toUpperCase();
  }

  if (!fullName || !fullName.trim()) {
    return 'CH';
  }
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  const secondIndex =
    parts.length >= 3 ? Math.floor(parts.length / 2) : parts.length - 1;
  return `${parts[0][0] ?? ''}${parts[secondIndex][0] ?? ''}`.toUpperCase();
}

/**
 * Resuelve la etiqueta legible en español del rol principal del usuario priorizando jerarquía funcional.
 */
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

/**
 * Determina el identificador del departamento principal del trabajador combinando su perfil
 * completo (`departments[].isPrimary`), `userProfile.departmentId`, `myDepartments` y la sesión JWT.
 */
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

/**
 * Calcula una etiqueta resumida de alcance organizacional y nivel ABAC máximo según permisos efectivos.
 */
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
