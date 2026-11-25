import type { RoleType, SystemPermission } from '../../iam/types/iam.types';
import type { DepartmentResource } from '../../organization/types/organization.types';
import type {
  AssignedDocumentItem,
  AuditPkiPreviewRecord,
  DocumentSeriesItem,
  SidebarSeriesItem,
  VirtualExpedientSummary,
} from '../types/documents.types';

function matchesArea(name: string | undefined | null, keywords: string[]): boolean {
  if (!name) return false;
  const normalized = name.toLowerCase();
  return keywords.some((kw) => normalized.includes(kw));
}

const HR_DOCUMENTS: AssignedDocumentItem[] = [
  {
    documentId: 'doc-hr-0842',
    documentCode: 'DOC-RRHH-0842',
    title: 'Contrato de Trabajo Sujeto a Modalidad - Área Operativa',
    expedientCode: 'EXP-2026-011',
    expedientTitle: 'Incorporación de Talento Q4',
    seriesCode: 'SER-RRHH-01',
    seriesName: 'Contratos Laborales y Convenios',
    departmentName: 'Human Resources',
    confidentiality: 'CONFIDENTIAL',
    status: 'PENDING_SIGNATURE',
    assignedAtLabel: 'Hoy, 09:45',
    assignedTimestamp: 202611100945,
    requiresDnieSignature: true,
    summary:
      'Contrato individual de trabajo sujeto a modalidad por inicio de actividad institucional, validado por coordinación de área y listo para firma digital con DNIe.',
  },
  {
    documentId: 'doc-hr-0019',
    documentCode: 'ADEN-RRHH-0019',
    title: 'Adenda N.º 2 - Renovación Jefatura de Operaciones',
    expedientCode: 'EXP-2026-014',
    expedientTitle: 'Renovaciones Contractuales 2026',
    seriesCode: 'SER-RRHH-03',
    seriesName: 'Adendas y Modificatorias Contractuales',
    departmentName: 'Human Resources',
    confidentiality: 'RESTRICTED',
    status: 'PENDING_SIGNATURE',
    assignedAtLabel: 'Ayer, 16:30',
    assignedTimestamp: 202611091630,
    requiresDnieSignature: true,
    summary:
      'Prórroga de vigencia contractual con actualización de funciones ejecutivas y cláusula de reserva institucional.',
  },
  {
    documentId: 'doc-hr-0041',
    documentCode: 'MEM-RRHH-0041',
    title: 'Resolución Interna de Designación y Encargatura',
    expedientCode: 'EXP-2026-008',
    expedientTitle: 'Movilidad Interna y Licencias',
    seriesCode: 'SER-RRHH-04',
    seriesName: 'Memorandos y Resoluciones Internas',
    departmentName: 'Human Resources',
    confidentiality: 'INTERNAL',
    status: 'PENDING_SIGNATURE',
    assignedAtLabel: '07 Nov, 15:30',
    assignedTimestamp: 202611071530,
    requiresDnieSignature: true,
    summary:
      'Designación temporal de responsable técnico mientras dure el periodo de comisión institucional.',
  },
  {
    documentId: 'doc-hr-0104',
    documentCode: 'INF-ALT-2026-004',
    title: 'Informe de Alta e Inducción de Trabajador',
    expedientCode: 'EXP-2026-003',
    expedientTitle: 'Altas Institucionales 2026',
    seriesCode: 'SER-RRHH-02',
    seriesName: 'Legajos de Personal y Altas',
    departmentName: 'Human Resources',
    confidentiality: 'PUBLIC',
    status: 'IN_REVIEW',
    assignedAtLabel: '06 Nov, 11:20',
    assignedTimestamp: 202611061120,
    requiresDnieSignature: false,
    summary:
      'Acta de verificación documental de ingreso, inducción institucional y entrega de credenciales al trabajador.',
  },
  {
    documentId: 'doc-hr-0108',
    documentCode: 'LEG-RRHH-0108',
    title: 'Constancia de Acreditación de Legajo Digital',
    expedientCode: 'EXP-2026-003',
    expedientTitle: 'Altas Institucionales 2026',
    seriesCode: 'SER-RRHH-02',
    seriesName: 'Legajos de Personal y Altas',
    departmentName: 'Human Resources',
    confidentiality: 'INTERNAL',
    status: 'IN_REVIEW',
    assignedAtLabel: '05 Nov, 14:10',
    assignedTimestamp: 202611051410,
    requiresDnieSignature: false,
    summary:
      'Revisión de conformidad documental previa al cierre del legajo del trabajador.',
  },
  {
    documentId: 'doc-hr-0091',
    documentCode: 'DOC-RRHH-0791',
    title: 'Contrato de Prestación de Servicios Especializados',
    expedientCode: 'EXP-2026-002',
    expedientTitle: 'Contrataciones Q3',
    seriesCode: 'SER-RRHH-01',
    seriesName: 'Contratos Laborales y Convenios',
    departmentName: 'Human Resources',
    confidentiality: 'CONFIDENTIAL',
    status: 'SIGNED',
    assignedAtLabel: '02 Nov, 17:05',
    assignedTimestamp: 202611021705,
    requiresDnieSignature: true,
    summary:
      'Documento firmado electrónicamente con sello de tiempo y custodia institucional.',
  },
  {
    documentId: 'doc-hr-0088',
    documentCode: 'ADEN-RRHH-0014',
    title: 'Adenda N.º 1 - Actualización de Sede Operativa',
    expedientCode: 'EXP-2026-002',
    expedientTitle: 'Contrataciones Q3',
    seriesCode: 'SER-RRHH-03',
    seriesName: 'Adendas y Modificatorias Contractuales',
    departmentName: 'Human Resources',
    confidentiality: 'INTERNAL',
    status: 'SIGNED',
    assignedAtLabel: '30 Oct, 10:15',
    assignedTimestamp: 202610301015,
    requiresDnieSignature: true,
    summary: 'Adenda firmada digitalmente y verificada con certificado vigente.',
  },
  {
    documentId: 'doc-hr-0076',
    documentCode: 'MEM-RRHH-0032',
    title: 'Memorando Circular de Jornada Institucional',
    expedientCode: 'EXP-2026-001',
    expedientTitle: 'Disposiciones Administrativas 2026',
    seriesCode: 'SER-RRHH-04',
    seriesName: 'Memorandos y Resoluciones Internas',
    departmentName: 'Human Resources',
    confidentiality: 'PUBLIC',
    status: 'SIGNED',
    assignedAtLabel: '24 Oct, 09:00',
    assignedTimestamp: 202610240900,
    requiresDnieSignature: true,
    summary: 'Circular institucional firmada y publicada en archivo central.',
  },
];

const GENERAL_INSTITUTIONAL_DOCUMENTS: AssignedDocumentItem[] = [
  {
    documentId: 'doc-gen-0842',
    documentCode: 'DOC-2026-0842',
    title: 'Contrato de Cooperación Técnica Interinstitucional',
    expedientCode: 'EXP-2026-001',
    expedientTitle: 'Proyecto Agua Potable',
    seriesCode: 'SER-ADM-02',
    seriesName: 'Convenios de Cooperación Institucional',
    departmentName: 'General Administration',
    confidentiality: 'CONFIDENTIAL',
    status: 'PENDING_SIGNATURE',
    assignedAtLabel: 'Hoy, 09:45',
    assignedTimestamp: 202611100945,
    requiresDnieSignature: true,
    summary:
      'Convenio marco de cooperación técnica con anexo financiero y cláusulas de seguimiento documental.',
  },
  {
    documentId: 'doc-gen-0019',
    documentCode: 'CONTR-2026-019',
    title: 'Adenda N.º 2 al Convenio de Saneamiento Norte',
    expedientCode: 'EXP-2026-014',
    expedientTitle: 'Saneamiento Norte',
    seriesCode: 'SER-ADM-02',
    seriesName: 'Convenios de Cooperación Institucional',
    departmentName: 'General Administration',
    confidentiality: 'RESTRICTED',
    status: 'PENDING_SIGNATURE',
    assignedAtLabel: 'Ayer, 16:30',
    assignedTimestamp: 202611091630,
    requiresDnieSignature: true,
    summary: 'Modificatoria de cronograma y presupuesto sujeta a firma ejecutiva con DNIe.',
  },
  {
    documentId: 'doc-gen-0004',
    documentCode: 'INF-TEC-2026-004',
    title: 'Informe Técnico de Equipamiento y Recepción',
    expedientCode: 'EXP-2026-003',
    expedientTitle: 'Equipamiento Institucional',
    seriesCode: 'SER-OPE-02',
    seriesName: 'Informes Técnicos de Supervisión',
    departmentName: 'Document Operations',
    confidentiality: 'PUBLIC',
    status: 'PENDING_SIGNATURE',
    assignedAtLabel: '07 Nov, 15:30',
    assignedTimestamp: 202611071530,
    requiresDnieSignature: true,
    summary: 'Informe de verificación técnica de equipamiento entregado en sede operativa.',
  },
  {
    documentId: 'doc-gen-0102',
    documentCode: 'RES-DIR-2026-018',
    title: 'Resolución Directoral de Aprobación de Presupuesto',
    expedientCode: 'EXP-2026-005',
    expedientTitle: 'Plan Operativo Anual',
    seriesCode: 'SER-ADM-01',
    seriesName: 'Resoluciones de Dirección General',
    departmentName: 'General Administration',
    confidentiality: 'CONFIDENTIAL',
    status: 'IN_REVIEW',
    assignedAtLabel: '06 Nov, 12:00',
    assignedTimestamp: 202611061200,
    requiresDnieSignature: false,
    summary: 'Propuesta de resolución presupuestal pendiente de visto bueno técnico.',
  },
  {
    documentId: 'doc-gen-0080',
    documentCode: 'ACT-DIR-2026-011',
    title: 'Acta de Sesión Ordinaria de Consejo Directivo',
    expedientCode: 'EXP-2026-005',
    expedientTitle: 'Plan Operativo Anual',
    seriesCode: 'SER-ADM-03',
    seriesName: 'Actas de Consejo Directivo',
    departmentName: 'General Administration',
    confidentiality: 'RESTRICTED',
    status: 'SIGNED',
    assignedAtLabel: '01 Nov, 18:15',
    assignedTimestamp: 202611011815,
    requiresDnieSignature: true,
    summary: 'Acta oficial sellada cronológicamente con firma digital DNIe.',
  },
];

const HR_SERIES: DocumentSeriesItem[] = [
  {
    seriesId: 'ser-rrhh-01',
    seriesCode: 'SER-RRHH-01',
    name: 'Contratos Laborales y Convenios',
    description: 'Contratos a plazo fijo, indeterminado y convenios formativos de trabajadores',
    documentaryValue: 'LEGAL_FINANCIAL',
    documentaryValueLabel: 'Legal / Administrativo',
    retentionYears: 10,
    retentionYearsLabel: '10 Años',
    retentionDetail: '(Archivo Central)',
    associatedExpedientsCount: 4,
    sidebarGroupLabel: 'Contratos Laborales',
  },
  {
    seriesId: 'ser-rrhh-02',
    seriesCode: 'SER-RRHH-02',
    name: 'Legajos de Personal y Altas',
    description: 'Fichas de ingreso, declaraciones juradas y acreditaciones institucionales',
    documentaryValue: 'ADMINISTRATIVE_HR',
    documentaryValueLabel: 'Administrativo / RR.HH.',
    retentionYears: 15,
    retentionYearsLabel: '15 Años',
    retentionDetail: '(Preservación Permanente)',
    associatedExpedientsCount: 12,
    sidebarGroupLabel: 'Legajos de Personal',
  },
  {
    seriesId: 'ser-rrhh-03',
    seriesCode: 'SER-RRHH-03',
    name: 'Adendas y Modificatorias Contractuales',
    description: 'Prórrogas de vigencia, adecuaciones salariales y encargaturas',
    documentaryValue: 'LEGAL_FINANCIAL',
    documentaryValueLabel: 'Legal / Financiero',
    retentionYears: 7,
    retentionYearsLabel: '7 Años',
    retentionDetail: '(Archivo Institucional)',
    associatedExpedientsCount: 3,
    sidebarGroupLabel: 'Adendas Contractuales',
  },
  {
    seriesId: 'ser-rrhh-04',
    seriesCode: 'SER-RRHH-04',
    name: 'Memorandos y Resoluciones Internas',
    description: 'Disposiciones de movilidad interna, licencias y comunicados oficiales',
    documentaryValue: 'ADMINISTRATIVE_HR',
    documentaryValueLabel: 'Administrativo / RR.HH.',
    retentionYears: 5,
    retentionYearsLabel: '5 Años',
    retentionDetail: '(Archivo de Gestión)',
    associatedExpedientsCount: 5,
    sidebarGroupLabel: 'Memorandos',
  },
];

const GENERAL_ADMIN_SERIES: DocumentSeriesItem[] = [
  {
    seriesId: 'ser-adm-01',
    seriesCode: 'SER-ADM-01',
    name: 'Resoluciones de Dirección General',
    description: 'Disposiciones ejecutivas y lineamientos normativos institucionales',
    documentaryValue: 'LEGAL_FINANCIAL',
    documentaryValueLabel: 'Legal / Financiero',
    retentionYears: 15,
    retentionYearsLabel: '15 Años',
    retentionDetail: '(Preservación Permanente)',
    associatedExpedientsCount: 6,
    sidebarGroupLabel: 'Resoluciones',
  },
  {
    seriesId: 'ser-adm-02',
    seriesCode: 'SER-ADM-02',
    name: 'Convenios de Cooperación Institucional',
    description: 'Acuerdos de cooperación técnica, donación y financiamiento externo',
    documentaryValue: 'LEGAL_FINANCIAL',
    documentaryValueLabel: 'Legal / Financiero',
    retentionYears: 10,
    retentionYearsLabel: '10 Años',
    retentionDetail: '(Archivo Central)',
    associatedExpedientsCount: 4,
    sidebarGroupLabel: 'Convenios',
  },
  {
    seriesId: 'ser-adm-03',
    seriesCode: 'SER-ADM-03',
    name: 'Actas de Sesión de Consejo Directivo',
    description: 'Actas certificadas mediante firma digital con DNIe',
    documentaryValue: 'ADMINISTRATIVE_HR',
    documentaryValueLabel: 'Administrativo / Normativo',
    retentionYears: 20,
    retentionYearsLabel: '20 Años',
    retentionDetail: '(Preservación Permanente)',
    associatedExpedientsCount: 9,
    sidebarGroupLabel: 'Actas Directivas',
  },
];

const OPERATIONS_SERIES: DocumentSeriesItem[] = [
  {
    seriesId: 'ser-ope-01',
    seriesCode: 'SER-OPE-01',
    name: 'Contratos de Donación e Inversión',
    description: 'Expedientes de cooperación y fondos concursables en ejecución',
    documentaryValue: 'LEGAL_FINANCIAL',
    documentaryValueLabel: 'Legal / Financiero',
    retentionYears: 5,
    retentionYearsLabel: '5 Años',
    retentionDetail: '(Archivo Central)',
    associatedExpedientsCount: 3,
    sidebarGroupLabel: 'Contratos',
  },
  {
    seriesId: 'ser-ope-02',
    seriesCode: 'SER-OPE-02',
    name: 'Informes Técnicos de Supervisión',
    description: 'Reportes de avance físico, valorizaciones y control operativo',
    documentaryValue: 'TECHNICAL_OPERATIVE',
    documentaryValueLabel: 'Técnico / Operativo',
    retentionYears: 10,
    retentionYearsLabel: '10 Años',
    retentionDetail: '(Preservación Permanente)',
    associatedExpedientsCount: 12,
    sidebarGroupLabel: 'Informes Técnicos',
  },
  {
    seriesId: 'ser-ope-03',
    seriesCode: 'SER-OPE-03',
    name: 'Adendas y Modificatorias de Obra',
    description: 'Ampliaciones de plazo, reprogramaciones y reajustes técnicos',
    documentaryValue: 'LEGAL_FINANCIAL',
    documentaryValueLabel: 'Legal / Financiero',
    retentionYears: 7,
    retentionYearsLabel: '7 Años',
    retentionDetail: '(Archivo Institucional)',
    associatedExpedientsCount: 2,
    sidebarGroupLabel: 'Adendas',
  },
  {
    seriesId: 'ser-ope-04',
    seriesCode: 'SER-OPE-04',
    name: 'Actas de Entrega y Recepción',
    description: 'Conformidad técnica final y liquidaciones documentales',
    documentaryValue: 'TECHNICAL_OPERATIVE',
    documentaryValueLabel: 'Técnico / Operativo',
    retentionYears: 5,
    retentionYearsLabel: '5 Años',
    retentionDetail: '(Archivo Central)',
    associatedExpedientsCount: 5,
    sidebarGroupLabel: 'Actas Técnicas',
  },
];

const IT_SECURITY_SERIES: DocumentSeriesItem[] = [
  {
    seriesId: 'ser-sec-01',
    seriesCode: 'SER-SEC-01',
    name: 'Políticas de Seguridad de la Información',
    description: 'Lineamientos de control de acceso, tarjetas inteligentes y gestión de cuentas',
    documentaryValue: 'TECHNICAL_OPERATIVE',
    documentaryValueLabel: 'Técnico / Seguridad',
    retentionYears: 10,
    retentionYearsLabel: '10 Años',
    retentionDetail: '(Archivo Central)',
    associatedExpedientsCount: 4,
    sidebarGroupLabel: 'Políticas de Seguridad',
  },
  {
    seriesId: 'ser-sec-02',
    seriesCode: 'SER-SEC-02',
    name: 'Reportes de Integridad y Registro de Auditoría',
    description: 'Constancias de verificación documental y sellado de tiempo',
    documentaryValue: 'TECHNICAL_OPERATIVE',
    documentaryValueLabel: 'Técnico / Auditoría',
    retentionYears: 15,
    retentionYearsLabel: '15 Años',
    retentionDetail: '(Preservación Permanente)',
    associatedExpedientsCount: 7,
    sidebarGroupLabel: 'Reportes de Auditoría',
  },
  {
    seriesId: 'ser-sec-03',
    seriesCode: 'SER-SEC-03',
    name: 'Actas de Registro de Cuentas y DNIe',
    description: 'Registros de alta de trabajadores, certificados digitales y permisos',
    documentaryValue: 'ADMINISTRATIVE_HR',
    documentaryValueLabel: 'Administrativo / Accesos',
    retentionYears: 7,
    retentionYearsLabel: '7 Años',
    retentionDetail: '(Archivo Institucional)',
    associatedExpedientsCount: 6,
    sidebarGroupLabel: 'Actas de Cuentas',
  },
];

/**
 * Catálogo demostrativo local y proveedor de respaldo (fallback) para gestión documental.
 *
 * Propósito arquitectónico:
 * - Suministra documentos, series documentales, expedientes virtuales y registros de auditoría PKI
 *   de ejemplo cuando el entorno aún no tiene documentos reales persistidos en el backend o durante
 *   vistas previas locales sin UUID real (`!isUuid(documentId)`).
 * - Adapta el catálogo de muestra según el departamento o perfil institucional del usuario
 *   (ej. contexto RR.HH. vs. Administración General/Operaciones).
 */
export const documentManagementMockService = {
  /** Retorna documentos de muestra contextualizados por departamento o perfil de cargo. */
  getAssignedDocumentsForUser(params: {
    primaryDepartmentName?: string | null;
    businessProfileName?: string | null;
    activeRoles?: RoleType[];
    activePermissions?: SystemPermission[];
  }): AssignedDocumentItem[] {
    const isHrContext =
      matchesArea(params.primaryDepartmentName, [
        'human resources',
        'recursos humanos',
        'talento',
        'talent',
        'welfare',
      ]) ||
      matchesArea(params.businessProfileName, [
        'human resources',
        'recursos humanos',
        'rrhh',
      ]);

    return isHrContext ? HR_DOCUMENTS : GENERAL_INSTITUTIONAL_DOCUMENTS;
  },

  /** Retorna series documentales demostrativas acordes al departamento indicado. */
  getSeriesForDepartment(department: DepartmentResource): DocumentSeriesItem[] {
    if (
      matchesArea(department.name, [
        'human resources',
        'recursos humanos',
        'talento',
        'talent',
        'welfare',
      ])
    ) {
      return HR_SERIES;
    }
    if (matchesArea(department.name, ['operations', 'operaciones', 'proyecto'])) {
      return OPERATIONS_SERIES;
    }
    if (matchesArea(department.name, ['security', 'seguridad', 'it', 'tecnolog'])) {
      return IT_SECURITY_SERIES;
    }
    if (matchesArea(department.name, ['general', 'gerencia', 'administraci'])) {
      return GENERAL_ADMIN_SERIES;
    }

    const codePrefix = `DEP${String(department.departmentId).padStart(2, '0')}`;
    return [
      {
        seriesId: `ser-${department.departmentId}-01`,
        seriesCode: `SER-${codePrefix}-01`,
        name: `Expedientes de Gestión - ${department.name}`,
        description: `Documentación operativa y tramitación asignada a ${department.name}`,
        documentaryValue: 'TECHNICAL_OPERATIVE',
        documentaryValueLabel: 'Técnico / Operativo',
        retentionYears: 7,
        retentionYearsLabel: '7 Años',
        retentionDetail: '(Archivo Institucional)',
        associatedExpedientsCount: 4,
        sidebarGroupLabel: 'Expedientes de Gestión',
      },
      {
        seriesId: `ser-${department.departmentId}-02`,
        seriesCode: `SER-${codePrefix}-02`,
        name: 'Memorandos y Actas de Coordinación',
        description: 'Comunicaciones internas y actas suscritas con certificado digital',
        documentaryValue: 'ADMINISTRATIVE_HR',
        documentaryValueLabel: 'Administrativo / Interno',
        retentionYears: 5,
        retentionYearsLabel: '5 Años',
        retentionDetail: '(Archivo de Gestión)',
        associatedExpedientsCount: 3,
        sidebarGroupLabel: 'Memorandos',
      },
    ];
  },

  /** Genera accesos rápidos de series para el menú lateral cuando no hay series reales cargadas. */
  getSidebarSeriesForUser(departments: DepartmentResource[]): SidebarSeriesItem[] {
    const primaryDept = departments[0];
    if (!primaryDept) {
      return HR_SERIES.slice(0, 3).map((s) => ({
        seriesCode: s.seriesCode,
        label: s.sidebarGroupLabel,
        departmentId: 2,
      }));
    }

    return documentManagementMockService
      .getSeriesForDepartment(primaryDept)
      .slice(0, 3)
      .map((s) => ({
        seriesCode: s.seriesCode,
        label: s.sidebarGroupLabel,
        departmentId: primaryDept.departmentId,
      }));
  },

  /** Retorna expedientes virtuales de respaldo cuando la API no devuelve expedientes reales. */
  getVirtualExpedientsForUser(departments: DepartmentResource[]): VirtualExpedientSummary[] {
    const primaryDept = departments[0];
    if (
      primaryDept &&
      matchesArea(primaryDept.name, [
        'human resources',
        'recursos humanos',
        'talento',
        'talent',
        'welfare',
      ])
    ) {
      return [
        {
          expedientCode: 'EXP-2026-011',
          title: 'Incorporación Talento Q4',
          description: 'Documentación de selección, evaluación y contratos del cuarto trimestre.',
          departmentId: primaryDept.departmentId,
          status: 'ACTIVE',
          confidentialityLevel: 'CONFIDENTIAL',
          seriesCode: 'SER-RRHH-01',
          seriesName: 'Contratos Laborales y Convenios',
        },
        {
          expedientCode: 'EXP-2026-014',
          title: 'Renovaciones Contractuales 2026',
          description: 'Adendas de renovación y prórroga de contratos de personal.',
          departmentId: primaryDept.departmentId,
          status: 'IN_REVIEW',
          confidentialityLevel: 'RESTRICTED',
          seriesCode: 'SER-RRHH-03',
          seriesName: 'Adendas y Modificatorias Contractuales',
        },
      ];
    }

    const deptId = primaryDept?.departmentId ?? 1;
    return [
      {
        expedientCode: 'EXP-2026-001',
        title: 'Proyecto Agua Potable',
        description: 'Documentación técnica y administrativa del proyecto.',
        departmentId: deptId,
        status: 'ACTIVE',
        confidentialityLevel: 'CONFIDENTIAL',
        seriesCode: 'SER-ADM-02',
        seriesName: 'Convenios de Cooperación Institucional',
      },
      {
        expedientCode: 'EXP-2026-014',
        title: 'Saneamiento Norte',
        description: 'Convenios y adendas operativas de ejecución.',
        departmentId: deptId,
        status: 'IN_REVIEW',
        confidentialityLevel: 'RESTRICTED',
        seriesCode: 'SER-ADM-02',
        seriesName: 'Convenios de Cooperación Institucional',
      },
    ];
  },

  /** Retorna eventos de auditoría PKI simulados para previsualización en el panel de auditoría. */
  getMockAuditPkiPreview(): AuditPkiPreviewRecord[] {
    return [
      {
        auditId: 'AUD-9041',
        eventCode: 'INICIO_SESION_DNIE',
        actorUsername: 'carlos.mendoza',
        summary: 'Validación de certificado DNIe y apertura de sesión segura',
        timestampLabel: 'Hoy, 09:30',
        hmacVerified: true,
      },
      {
        auditId: 'AUD-9040',
        eventCode: 'VERIFICACION_TARJETA',
        actorUsername: 'carlos.mendoza',
        summary: 'Presencia de tarjeta DNIe confirmada en lectora local',
        timestampLabel: 'Hoy, 09:31',
        hmacVerified: true,
      },
      {
        auditId: 'AUD-9039',
        eventCode: 'ACCESO_DOCUMENTO',
        actorUsername: 'sistema',
        summary: 'Autorización de lectura sobre expediente de nivel restringido',
        timestampLabel: 'Ayer, 17:45',
        hmacVerified: true,
      },
    ];
  },
};
