import type {
  AccessPolicyResource,
  AuthenticatedSessionResource,
  BusinessProfileResource,
  ConfidentialityLevel,
  RoleResource,
  RoleType,
  SystemPermission,
  UserAuthorizationProfileResource,
} from '../../features/iam/types/iam.types';
import type {
  DepartmentResource,
  UserResource,
} from '../../features/organization/types/organization.types';

export const CONFIDENTIALITY_ORDINAL: Record<ConfidentialityLevel, number> = {
  PUBLIC: 0,
  INTERNAL: 1,
  CONFIDENTIAL: 2,
  RESTRICTED: 3,
};

export const ORDERED_CONFIDENTIALITY_LEVELS: ConfidentialityLevel[] = [
  'PUBLIC',
  'INTERNAL',
  'CONFIDENTIAL',
  'RESTRICTED',
];

export const CONFIDENTIALITY_META: Record<
  ConfidentialityLevel,
  {
    label: string;
    shortBadge: string;
    description: string;
    badgeClass: string;
    darkBadgeClass: string;
  }
> = {
  PUBLIC: {
    label: 'Público',
    shortBadge: 'Público',
    description: 'Información institucional de consulta general sin restricción de área.',
    badgeClass: 'bg-slate-100 border-slate-200 text-slate-700',
    darkBadgeClass: 'bg-slate-800 border-slate-700 text-slate-300',
  },
  INTERNAL: {
    label: 'Interno',
    shortBadge: 'Interno',
    description:
      'Documentación operativa interna autorizada para los trabajadores del departamento o sub-departamento.',
    badgeClass: 'bg-blue-50 border-blue-200 text-blue-700',
    darkBadgeClass: 'bg-blue-950/80 border-blue-800/80 text-blue-300',
  },
  CONFIDENTIAL: {
    label: 'Confidencial',
    shortBadge: 'Confidencial',
    description:
      'Legajos, contratos y revisiones técnicas reservadas a especialistas y coordinadores.',
    badgeClass: 'bg-rose-50 border-rose-200 text-rose-700',
    darkBadgeClass: 'bg-rose-950/80 border-rose-800/80 text-rose-300',
  },
  RESTRICTED: {
    label: 'Restringido',
    shortBadge: 'Restringido',
    description:
      'Máxima reserva institucional. Requiere validación de PIN con DNIe para operar.',
    badgeClass: 'bg-amber-50 border-amber-200 text-amber-800',
    darkBadgeClass: 'bg-amber-950/80 border-amber-700/80 text-amber-300',
  },
};

export const PERMISSION_LABELS_ES: Record<
  string,
  { code: string; label: string; domain: string }
> = {
  accounts_create: {
    code: 'accounts:create',
    label: 'Registrar nuevos trabajadores y cuentas',
    domain: 'Personal',
  },
  accounts_read: {
    code: 'accounts:read',
    label: 'Consultar cuentas de acceso',
    domain: 'Personal',
  },
  users_read: {
    code: 'users:read',
    label: 'Consultar directorio de trabajadores',
    domain: 'Personal',
  },
  users_search: {
    code: 'users:search',
    label: 'Buscar trabajador por DNI',
    domain: 'Personal',
  },
  users_update: {
    code: 'users:update',
    label: 'Actualizar datos y departamentos de trabajadores',
    domain: 'Personal',
  },
  organizations_manage: {
    code: 'organizations:manage',
    label: 'Gestionar departamentos y unidades',
    domain: 'Organización',
  },
  documents_create: {
    code: 'documents:create',
    label: 'Crear expedientes y documentos',
    domain: 'Documentos',
  },
  documents_review: {
    code: 'documents:review',
    label: 'Revisar y visar documentos',
    domain: 'Documentos',
  },
  documents_sign: {
    code: 'documents:sign',
    label: 'Firmar documentos con DNIe',
    domain: 'Firma Digital',
  },
  security_read: {
    code: 'security:read',
    label: 'Consultar catálogo de cargos y permisos',
    domain: 'Administración',
  },
  security_manage: {
    code: 'security:manage',
    label: 'Administrar cargos y niveles de acceso',
    domain: 'Administración',
  },
  audit_read: {
    code: 'audit:read',
    label: 'Consultar registro de auditoría',
    domain: 'Auditoría',
  },
  audit_verify: {
    code: 'audit:verify',
    label: 'Verificar integridad de registros',
    domain: 'Auditoría',
  },
  audit_manage: {
    code: 'audit:manage',
    label: 'Configurar eventos de auditoría',
    domain: 'Auditoría',
  },
};

export function normalizePermissionKey(perm: string): string {
  return perm.trim().toLowerCase().replace(/:/g, '_');
}

export function formatPermissionBadge(perm: string): {
  code: string;
  label: string;
  domain: string;
} {
  const key = normalizePermissionKey(perm);
  return (
    PERMISSION_LABELS_ES[key] ?? {
      code: perm.toLowerCase().replace(/_/g, ':'),
      label: perm,
      domain: 'Sistema',
    }
  );
}

/**
 * Catálogo de Roles del Sistema con descripciones institucionales claras
 */
export const CATALOG_ROLES: Record<string, RoleResource> = {
  ROLE_SYSTEM_ADMINISTRATOR: {
    roleId: 1,
    roleName: 'Administración General del Sistema',
    roleType: 'ADMINISTRATOR',
    description:
      'Administración de cuentas, estructura departamental y configuración general',
    permissions: [
      'ACCOUNTS_CREATE',
      'ACCOUNTS_READ',
      'USERS_READ',
      'USERS_SEARCH',
      'USERS_UPDATE',
      'ORGANIZATIONS_MANAGE',
      'SECURITY_READ',
      'SECURITY_MANAGE',
    ],
    accessPolicies: [
      {
        policyId: 'pol-sys-admin',
        roleId: 1,
        resourceSensitivity: 'RESTRICTED',
        description: 'Acceso completo con confirmación de PIN mediante DNIe',
        requiresPinReauth: true,
      },
    ],
  },
  ROLE_HR_DIRECTORY_OPERATOR: {
    roleId: 2,
    roleName: 'Gestión de Directorio de Personal',
    roleType: 'ADMINISTRATOR',
    description:
      'Consulta y actualización de fichas de trabajadores y asignación de departamentos',
    permissions: ['USERS_READ', 'USERS_SEARCH', 'USERS_UPDATE'],
    accessPolicies: [
      {
        policyId: 'pol-hr-dir',
        roleId: 2,
        resourceSensitivity: 'CONFIDENTIAL',
        description: 'Acceso a fichas de trabajadores y legajos confidenciales',
        requiresPinReauth: false,
      },
    ],
  },
  ROLE_HR_IDENTITY_PROVISIONER: {
    roleId: 3,
    roleName: 'Registro e Incorporación de Trabajadores',
    roleType: 'ADMINISTRATOR',
    description:
      'Alta de nuevos trabajadores, creación de cuentas de acceso y asignación de cargos',
    permissions: ['ACCOUNTS_CREATE', 'ACCOUNTS_READ'],
    accessPolicies: [
      {
        policyId: 'pol-hr-prov',
        roleId: 3,
        resourceSensitivity: 'RESTRICTED',
        description: 'Autorización de alta de personal con confirmación de PIN',
        requiresPinReauth: true,
      },
    ],
  },
  ROLE_DOCUMENT_CREATOR: {
    roleId: 4,
    roleName: 'Elaboración de Expedientes y Documentos',
    roleType: 'CREATOR',
    description: 'Apertura de expedientes y carga de documentos internos en borrador',
    permissions: ['DOCUMENTS_CREATE', 'USERS_SEARCH'],
    accessPolicies: [
      {
        policyId: 'pol-doc-creator',
        roleId: 4,
        resourceSensitivity: 'INTERNAL',
        description: 'Acceso operativo a documentos públicos e internos de su unidad',
        requiresPinReauth: false,
      },
    ],
  },
  ROLE_TECHNICAL_REVIEWER: {
    roleId: 5,
    roleName: 'Revisión y Visado Técnico',
    roleType: 'REVIEWER',
    description: 'Evaluación y conformidad técnica de documentos en etapa de revisión',
    permissions: ['DOCUMENTS_REVIEW', 'USERS_SEARCH'],
    accessPolicies: [
      {
        policyId: 'pol-tech-reviewer',
        roleId: 5,
        resourceSensitivity: 'CONFIDENTIAL',
        description: 'Acceso de coordinación para revisión de documentos confidenciales',
        requiresPinReauth: false,
      },
    ],
  },
  ROLE_LEGAL_SIGNER: {
    roleId: 6,
    roleName: 'Firma Digital Ejecutiva',
    roleType: 'SIGNER',
    description: 'Aprobación final y firma digital de documentos oficiales con DNIe',
    permissions: ['DOCUMENTS_SIGN', 'DOCUMENTS_REVIEW', 'USERS_SEARCH'],
    accessPolicies: [
      {
        policyId: 'pol-legal-signer',
        roleId: 6,
        resourceSensitivity: 'RESTRICTED',
        description: 'Autorización de firma digital sobre documentos restringidos',
        requiresPinReauth: true,
      },
    ],
  },
  ROLE_COMPLIANCE_AUDITOR: {
    roleId: 7,
    roleName: 'Supervisión y Control Interno',
    roleType: 'AUDITOR',
    description: 'Consulta de registros de auditoría y verificación de documentos',
    permissions: ['AUDIT_READ', 'AUDIT_VERIFY', 'SECURITY_READ', 'USERS_READ'],
    accessPolicies: [
      {
        policyId: 'pol-auditor',
        roleId: 7,
        resourceSensitivity: 'RESTRICTED',
        description: 'Acceso de lectura para supervisión y control institucional',
        requiresPinReauth: false,
      },
    ],
  },
};

/**
 * Catálogo de los 7 Cargos Institucionales con vínculo departamental opcional
 */
export const FALLBACK_BUSINESS_PROFILES: BusinessProfileResource[] = [
  {
    businessProfileId: 1,
    businessProfileName: 'System Platform Administrator',
    description:
      'Administrador de sistemas encargado de las cuentas, departamentos y configuración general de la plataforma.',
    departmentName: 'Information Security & IT',
    roles: [CATALOG_ROLES.ROLE_SYSTEM_ADMINISTRATOR],
  },
  {
    businessProfileId: 2,
    businessProfileName: 'Human Resources Specialist',
    description:
      'Especialista de Recursos Humanos encargado de actualizar datos de trabajadores, asignar departamentos y elaborar expedientes del área.',
    departmentName: 'Human Resources',
    roles: [CATALOG_ROLES.ROLE_HR_DIRECTORY_OPERATOR, CATALOG_ROLES.ROLE_DOCUMENT_CREATOR],
  },
  {
    businessProfileId: 3,
    businessProfileName: 'Human Resources Manager',
    description:
      'Gerente de Recursos Humanos facultado para registrar nuevos trabajadores, administrar cargos del personal y firmar contratos laborales con DNIe.',
    departmentName: 'Human Resources',
    roles: [
      CATALOG_ROLES.ROLE_HR_DIRECTORY_OPERATOR,
      CATALOG_ROLES.ROLE_HR_IDENTITY_PROVISIONER,
      CATALOG_ROLES.ROLE_TECHNICAL_REVIEWER,
      CATALOG_ROLES.ROLE_LEGAL_SIGNER,
    ],
  },
  {
    businessProfileId: 4,
    businessProfileName: 'Operational Document Assistant',
    description:
      'Asistente operativo responsable de crear expedientes y elaborar documentos internos en su departamento o sub-departamento.',
    departmentName: null,
    roles: [CATALOG_ROLES.ROLE_DOCUMENT_CREATOR],
  },
  {
    businessProfileId: 5,
    businessProfileName: 'Technical Area Coordinator',
    description:
      'Coordinador de área encargado de elaborar expedientes y realizar la revisión técnica de documentos.',
    departmentName: null,
    roles: [CATALOG_ROLES.ROLE_DOCUMENT_CREATOR, CATALOG_ROLES.ROLE_TECHNICAL_REVIEWER],
  },
  {
    businessProfileId: 6,
    businessProfileName: 'Institutional Legal Director',
    description:
      'Director legal autorizado a revisar documentación reservada y firmar resoluciones y convenios con DNIe.',
    departmentName: 'General Administration',
    roles: [CATALOG_ROLES.ROLE_TECHNICAL_REVIEWER, CATALOG_ROLES.ROLE_LEGAL_SIGNER],
  },
  {
    businessProfileId: 7,
    businessProfileName: 'Internal Control Compliance Officer',
    description:
      'Responsable de control interno dedicado a la supervisión documental y revisión del registro de auditoría.',
    departmentName: 'General Administration',
    roles: [CATALOG_ROLES.ROLE_COMPLIANCE_AUDITOR],
  },
];

const PROFILE_DEPARTMENT_BINDING: Record<string, string | null> = {
  'human resources specialist': 'Human Resources',
  'human resources manager': 'Human Resources',
  'system platform administrator': 'Information Security & IT',
  'institutional legal director': 'General Administration',
  'internal control compliance officer': 'General Administration',
  'operational document assistant': null,
  'technical area coordinator': null,
};

/**
 * Enriquece un BusinessProfileResource proveniente del backend con sus políticas y vínculo departamental
 */
export function enrichBusinessProfileWithPolicies(
  profile: BusinessProfileResource
): BusinessProfileResource {
  const enrichedRoles = (profile.roles || []).map((role) => {
    const fallbackRole = CATALOG_ROLES[role.roleName];
    const policies: AccessPolicyResource[] =
      role.accessPolicies && role.accessPolicies.length > 0
        ? role.accessPolicies
        : fallbackRole?.accessPolicies || [
            {
              policyId: `pol-${role.roleId}`,
              roleId: role.roleId,
              resourceSensitivity:
                role.roleType === 'SIGNER' || role.roleType === 'AUDITOR'
                  ? 'RESTRICTED'
                  : role.roleType === 'REVIEWER'
                    ? 'CONFIDENTIAL'
                    : 'INTERNAL',
              description: role.description,
              requiresPinReauth: role.roleType === 'SIGNER',
            },
          ];

    return {
      ...role,
      accessPolicies: policies,
    };
  });

  const inferredDeptName =
    profile.departmentName !== undefined
      ? profile.departmentName
      : (PROFILE_DEPARTMENT_BINDING[profile.businessProfileName.toLowerCase()] ?? null);

  return {
    ...profile,
    departmentName: inferredDeptName,
    roles: enrichedRoles,
  };
}

/**
 * Calcula el resumen de nivel de acceso y permisos de un cargo
 */
export function summarizeBusinessProfileAbac(profile: BusinessProfileResource): {
  maxSensitivity: ConfidentialityLevel;
  requiresPinReauth: boolean;
  permissionsCount: number;
  allPermissions: SystemPermission[];
} {
  const enriched = enrichBusinessProfileWithPolicies(profile);
  let maxSensitivity: ConfidentialityLevel = 'PUBLIC';
  let requiresPinReauth = false;
  const permSet = new Set<string>();
  const allPermissions: SystemPermission[] = [];

  for (const role of enriched.roles) {
    for (const perm of role.permissions || []) {
      const norm = normalizePermissionKey(perm);
      if (!permSet.has(norm)) {
        permSet.add(norm);
        allPermissions.push(perm);
      }
    }
    for (const pol of role.accessPolicies || []) {
      if (
        CONFIDENTIALITY_ORDINAL[pol.resourceSensitivity] >
        CONFIDENTIALITY_ORDINAL[maxSensitivity]
      ) {
        maxSensitivity = pol.resourceSensitivity;
      }
      if (pol.requiresPinReauth) {
        requiresPinReauth = true;
      }
    }
  }

  return {
    maxSensitivity,
    requiresPinReauth,
    permissionsCount: allPermissions.length,
    allPermissions,
  };
}

/**
 * Calcula los IDs de departamentos y sub-departamentos a los que pertenece el trabajador,
 * sin incluir jamás el parentDepartmentId (ej. General Administration).
 */
export function computeScopedDepartmentIds(params: {
  session: AuthenticatedSessionResource | null;
  currentUser?: UserResource | null;
  myDepartments?: DepartmentResource[];
}): number[] {
  const { session, currentUser, myDepartments = [] } = params;
  const deptSet = new Set<number>();

  if (myDepartments.length > 0) {
    for (const d of myDepartments) {
      deptSet.add(d.departmentId);
      for (const sub of d.subDepartments || []) {
        deptSet.add(sub.departmentId);
      }
    }
  } else {
    if (currentUser?.departmentId) deptSet.add(currentUser.departmentId);
    if (session?.departmentId) deptSet.add(session.departmentId);
  }

  for (const d of currentUser?.departments || []) {
    deptSet.add(d.departmentId);
  }

  return Array.from(deptSet);
}

/**
 * Construye el perfil de autorización a partir de la sesión activa
 */
export function inferAuthorizationProfile(params: {
  session: AuthenticatedSessionResource | null;
  currentUser?: UserResource | null;
  myDepartments?: DepartmentResource[];
}): UserAuthorizationProfileResource | null {
  const { session, currentUser, myDepartments = [] } = params;
  if (!session) return null;

  const profileName =
    currentUser?.businessProfileName ||
    session.businessProfileName ||
    'Operational Document Assistant';

  const matchedCatalogProfile =
    FALLBACK_BUSINESS_PROFILES.find(
      (p) => p.businessProfileName.toLowerCase() === profileName.toLowerCase()
    ) ||
    FALLBACK_BUSINESS_PROFILES.find((p) =>
      session.activePermissions.some(
        (sp) => normalizePermissionKey(sp) === 'accounts_create'
      ) && session.activePermissions.some((sp) => normalizePermissionKey(sp) === 'documents_sign')
        ? p.businessProfileName === 'Human Resources Manager'
        : false
    );

  const roles: RoleResource[] = matchedCatalogProfile
    ? matchedCatalogProfile.roles
    : (session.activeRoles || []).map((roleType, idx) => ({
        roleId: idx + 1,
        roleName: `Rol ${roleType}`,
        roleType,
        description: `Función institucional ${roleType}`,
        permissions: session.activePermissions,
        accessPolicies: [
          {
            policyId: `inferred-${idx + 1}`,
            roleId: idx + 1,
            resourceSensitivity:
              roleType === 'SIGNER' || roleType === 'AUDITOR' || roleType === 'ADMINISTRATOR'
                ? 'RESTRICTED'
                : roleType === 'REVIEWER'
                  ? 'CONFIDENTIAL'
                  : 'INTERNAL',
            description: `Nivel de acceso asignado`,
            requiresPinReauth: roleType === 'SIGNER',
          },
        ],
      }));

  const normalizedSessionPerms = new Set(
    (session.activePermissions || []).map((p) => normalizePermissionKey(p))
  );

  const hasFullSecurityClearance = normalizedSessionPerms.has('security_manage');

  let maxConfidentialityLevel: ConfidentialityLevel = 'INTERNAL';
  const pinReauthSet = new Set<ConfidentialityLevel>();

  for (const role of roles) {
    for (const pol of role.accessPolicies || []) {
      if (
        CONFIDENTIALITY_ORDINAL[pol.resourceSensitivity] >
        CONFIDENTIALITY_ORDINAL[maxConfidentialityLevel]
      ) {
        maxConfidentialityLevel = pol.resourceSensitivity;
      }
      if (pol.requiresPinReauth) {
        pinReauthSet.add(pol.resourceSensitivity);
      }
    }
  }

  if (
    hasFullSecurityClearance ||
    normalizedSessionPerms.has('documents_sign') ||
    normalizedSessionPerms.has('accounts_create') ||
    normalizedSessionPerms.has('audit_read')
  ) {
    maxConfidentialityLevel = 'RESTRICTED';
  } else if (
    normalizedSessionPerms.has('documents_review') ||
    normalizedSessionPerms.has('users_update')
  ) {
    if (CONFIDENTIALITY_ORDINAL[maxConfidentialityLevel] < CONFIDENTIALITY_ORDINAL.CONFIDENTIAL) {
      maxConfidentialityLevel = 'CONFIDENTIAL';
    }
  }

  if (
    normalizedSessionPerms.has('documents_sign') ||
    normalizedSessionPerms.has('accounts_create') ||
    hasFullSecurityClearance
  ) {
    pinReauthSet.add('RESTRICTED');
  }

  const allowedConfidentialityLevels = ORDERED_CONFIDENTIALITY_LEVELS.filter(
    (lvl) => CONFIDENTIALITY_ORDINAL[lvl] <= CONFIDENTIALITY_ORDINAL[maxConfidentialityLevel]
  );

  const assignedDepartmentIds = computeScopedDepartmentIds({
    session,
    currentUser,
    myDepartments,
  });

  // IMPORTANTE: Solo security_manage, organizations_manage o audit_read otorgan acceso a todos los departamentos.
  // users_read NUNCA otorga acceso a departamentos ajenos como General Administration.
  const unrestrictedDepartmentAccess =
    hasFullSecurityClearance ||
    normalizedSessionPerms.has('organizations_manage') ||
    normalizedSessionPerms.has('audit_read');

  return {
    accountId: session.accountId,
    userId: session.userId,
    username: session.username,
    businessProfileId:
      currentUser?.businessProfileId ?? matchedCatalogProfile?.businessProfileId ?? 1,
    businessProfileName: profileName,
    businessProfileDescription:
      matchedCatalogProfile?.description ||
      'Cargo institucional con permisos de gestión documental y acceso por departamento.',
    hasFullSecurityClearance,
    maxConfidentialityLevel,
    allowedConfidentialityLevels,
    pinReauthRequiredLevels: Array.from(pinReauthSet),
    effectiveRoles: session.activeRoles as RoleType[],
    effectivePermissions: session.activePermissions,
    assignedDepartmentIds,
    roleScopedDepartmentIds: assignedDepartmentIds,
    unrestrictedDepartmentAccess,
    roles,
  };
}
