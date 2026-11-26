/**
 * Contratos de tipos TypeScript para Gestión Documental (ISO 15489 / ISO 23081),
 * Versionado inmutable MinIO WORM, Espacios de Firma PAdES-LTV y Verificación Multicapa.
 */
import type { SignedIntentEnvelope } from '../../../core/hardware/killAgent.types';

/** Nivel de confidencialidad ABAC asignado a un documento o versión. */
export type DocumentConfidentiality = 'PUBLIC' | 'INTERNAL' | 'CONFIDENTIAL' | 'RESTRICTED';

/** Estado del ciclo de vida archivístico y de firma de una versión documental. */
export type DocumentWorkflowStatus =
  | 'PENDING_SIGNATURE'
  | 'IN_REVIEW'
  | 'SIGNED'
  | 'DRAFT'
  | 'ARCHIVED'
  | 'DEEP_ARCHIVED';

/** Alias semántico de {@link DocumentWorkflowStatus} alineado al dominio `documentmanagement`. */
export type DocumentLifecycleState = DocumentWorkflowStatus;

/** Clasificación del valor documental ISO 15489 de una serie. */
export type DocumentaryValue = 'LEGAL_FINANCIAL' | 'TECHNICAL_OPERATIVE' | 'ADMINISTRATIVE_HR';

/** Rol funcional dentro de un flujo de firma electrónica (`SignatureSlot`). */
export type SignatureRole = 'AUTHOR' | 'REVIEWER' | 'APPROVER';

/** Modelo normalizado de documento utilizado en bandejas del Dashboard, recientes y visor modal. */
export interface AssignedDocumentItem {
  documentId: string;
  versionId?: string;
  currentVersionNumber?: number;
  documentCode: string;
  title: string;
  expedientCode: string;
  expedientTitle: string;
  seriesCode: string;
  seriesName: string;
  departmentName: string;
  confidentiality: DocumentConfidentiality;
  status: DocumentWorkflowStatus;
  assignedAtLabel: string;
  assignedTimestamp: number;
  requiresDnieSignature: boolean;
  summary: string;
  canAcceptNewVersion?: boolean;
  requiresSignature?: boolean;
  totalSignaturesCount?: number;
  pendingSignaturesCount?: number;
  completedSignaturesCount?: number;
  canCurrentUserSign?: boolean;
  signersSummary?: string | null;
}

/** Versión física inmutable custodiada en MinIO WORM (`DocumentVersion`). */
export interface DocumentVersionResource {
  versionId: string;
  documentId: string;
  versionNumber: number;
  lifecycleState: DocumentLifecycleState;
  confidentiality: DocumentConfidentiality;
  objectKey: string;
  hashSha256: string;
  storageBucket: string;
  storageVersionId: string | null;
  storageETag: string | null;
  retentionMode: string;
  retainUntilDate: string | null;
  legalHoldActive: boolean;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  immutableSealed: boolean;
  createdAt: string;
}

/** Metadatos descriptivos y técnicos ISO 23081 extraídos del PDF (`DocumentMetadata`). */
export interface DocumentMetadataResource {
  metadataId: string;
  title: string;
  semanticSummary: string | null;
  legalMandate: string | null;
  businessActivity: string | null;
  systemCreatorId: string | null;
  systemCreatorFullName: string | null;
  systemUploadDate: string | null;
  fileInternalAuthor: string | null;
  fileInternalCreationDate: string | null;
  softwareGenerator: string | null;
  originalFileName: string | null;
  mimeType: string | null;
  fileSizeBytes: number | null;
  pageCount: number | null;
}

/** Agregado administrativo `RecordDocument` devuelto por `/api/v1/documents`. */
export interface RecordDocumentResource {
  documentId: string;
  documentCode: string;
  expedientId: string;
  expedientCode: string;
  expedientTitle: string;
  seriesCode: string;
  seriesName: string;
  departmentId: number;
  departmentName: string;
  latestVersionId: string;
  currentVersionNumber: number;
  lifecycleState: DocumentLifecycleState;
  confidentiality: DocumentConfidentiality;
  retentionExpiryDate: string | null;
  canAcceptNewVersion: boolean;
  metadata: DocumentMetadataResource | null;
  versions: DocumentVersionResource[];
  createdAt: string;
  updatedAt: string;
  requiresSignature?: boolean;
  totalSignaturesCount?: number;
  pendingSignaturesCount?: number;
  completedSignaturesCount?: number;
  canCurrentUserSign?: boolean;
  signersSummary?: string | null;
}

/** Carga útil `multipart/form-data` para registrar un documento inicial en un expediente. */
export interface UploadDocumentPayload {
  file: File;
  expedientId: string;
  title: string;
  documentCode?: string;
  semanticSummary?: string;
  confidentiality?: DocumentConfidentiality;
}

/** Carga útil para incorporar una nueva versión PDF a un documento existente. */
export interface UploadNewVersionPayload {
  documentId: string;
  file: File;
  confidentiality?: DocumentConfidentiality;
}

export type SlotStatus = 'PENDING' | 'COMPLETED' | 'REJECTED';

export type DocumentValidityStatus =
  | 'VALID'
  | 'EXPIRING_SOON'
  | 'EXPIRED'
  | 'LEGAL_HOLD'
  | 'ARCHIVED';

export type CertificateValidityStatus =
  | 'VALID'
  | 'EXPIRING_SOON'
  | 'EXPIRED'
  | 'REVOKED'
  | 'UNVERIFIABLE';

export type TsaStatus =
  | 'VERIFIED'
  | 'AVAILABLE'
  | 'UNAVAILABLE'
  | 'DISABLED'
  | 'INVALID';

export type IntegrityVerdict = 'INTACT' | 'WITH_OBSERVATIONS' | 'TAMPERED';

export interface SignatureSlotEvaluationResource {
  slotId: string | null;
  signatureRole: string;
  anchorTag: string;
  pageNumber: number | null;
  coordinateX: number | null;
  coordinateY: number | null;
  width: number | null;
  height: number | null;
  status: SlotStatus;
  assignedUserId: string | null;
  assignedUserFullName: string | null;
  assignedUserDni: string | null;
  canCurrentUserSign: boolean;
  eligibilityReason: string;
  persistedSlot: boolean;
  signatureId: string | null;
  signatureDate: string | null;
  signerSubjectDn: string | null;
  certificateSerialNumber: string | null;
  hasTsaTimestamp: boolean;
  officialTsaTime: string | null;
  signatureRecordIntegrityValid: boolean;
}

export interface DocumentSignatureStatusResource {
  documentId: string;
  documentCode: string;
  versionId: string;
  versionNumber?: number;
  isLatestVersion?: boolean;
  lifecycleState: DocumentWorkflowStatus;
  totalSlots: number;
  pendingSlots: number;
  completedSlots: number;
  rejectedSlots: number;
  currentUserCanSign: boolean;
  currentUserEligibilityReason: string;
  slots: SignatureSlotEvaluationResource[];
}

export type DocumentSignatureStatusResponse = DocumentSignatureStatusResource;

export interface EligibleSignerResource {
  userId: string;
  fullName: string;
  dni: string;
  email: string;
  businessProfileName: string;
  departmentName: string | null;
  eligibleRoles: SignatureRole[];
}

export interface CreateSignatureSlotRequest {
  assignedUserId?: string | null;
  signatureRole: SignatureRole;
  anchorTag?: string;
  pageNumber?: number;
  coordinateX?: number;
  coordinateY?: number;
  width?: number;
  height?: number;
}

export interface PrepareDigitalSignatureRequest {
  slotId?: string | null;
  signerCertificatePem?: string | null;
}

export interface PreparedDigitalSignatureResponse {
  documentVersionId: string;
  slotId: string;
  preparedDocumentHash: string;
  originalVersionHash: string;
  subFilter: string;
  signingIntent?: SignedIntentEnvelope | null;
}

export interface RegisterDigitalSignatureRequest {
  slotId?: string | null;
  certificateDni: string;
  documentHash: string;
  signatureValue: string;
  signerSubjectDn?: string;
  certificateSerialNumber?: string;
  clientCertificatePem: string;
}

export interface RejectSignatureSlotRequest {
  rejectionReason: string;
}

export interface DocumentValidityResource {
  status: DocumentValidityStatus;
  lifecycleState: DocumentWorkflowStatus;
  retentionExpiryDate: string | null;
  wormRetainUntilDate: string | null;
  legalHoldActive: boolean;
  message: string;
}

export interface CertificateValidityResource {
  status: CertificateValidityStatus;
  subjectDn: string | null;
  issuerDn: string | null;
  serialNumber: string | null;
  notBefore: string | null;
  notAfter: string | null;
  datesValid: boolean;
  revocationStatus: string | null;
  message: string;
}

export interface TsaTimestampResource {
  status: TsaStatus;
  enabled: boolean;
  providerName: string | null;
  tsaUrl: string | null;
  officialTsaTime: string | null;
  serialNumber: string | null;
  message: string;
}

export interface IntegrityLayerResource {
  layerName: string;
  status: IntegrityVerdict;
  expectedValue: string | null;
  actualValue: string | null;
  summary: string;
  details: Record<string, unknown> | null;
}

export interface DocumentIntegrityComparisonResource {
  documentId: string;
  documentCode: string;
  versionId: string;
  versionNumber: number;
  overallVerdict: IntegrityVerdict;
  overallSummary: string;
  verifiedAt: string;
  storageVsVersionLayer: IntegrityLayerResource;
  versionVsSignatureLayer: IntegrityLayerResource;
  auditTrailHmacLayer: IntegrityLayerResource;
}

export interface EmbeddedPdfSignatureResource {
  fieldName: string;
  subFilter: string | null;
  padesProfile: string | null;
  signerCommonName: string | null;
  signerDni: string | null;
  signerSerialNumber: string | null;
  signingTime: string | null;
  signatureCryptographicallyValid: boolean;
  byteRangeCoversWholeDocument: boolean;
  hasRfc3161Timestamp: boolean;
  hasDssValidationData: boolean;
}

export interface VisualForgeryWarningResource {
  vectorCode: string;
  severity: string;
  pageNumber: number | null;
  fieldName: string | null;
  message: string;
}

/** Resumen consolidado de verificación PKI, vigencia, TSA e integridad del visor (`/viewer-summary`). */
export interface DocumentViewerSummaryResource {
  signatureStatus: DocumentSignatureStatusResource;
  documentValidity: DocumentValidityResource;
  certificateValidities: CertificateValidityResource[];
  tsaStatus: TsaTimestampResource;
  integrityComparison: DocumentIntegrityComparisonResource;
  embeddedSignatures?: EmbeddedPdfSignatureResource[];
  visualForgeryWarnings?: VisualForgeryWarningResource[];
}

export type DocumentViewerSummaryResponse = DocumentViewerSummaryResource;

/** Evento forense de trazabilidad del documento (`GET /api/v1/documents/{documentId}/audit-trail`). */
export interface DocumentTraceabilityEventResource {
  logId: number | string;
  timestamp: string;
  eventTypeCode: string;
  eventTypeName: string;
  category: string;
  severity: string;
  actorId: string | null;
  actorDisplayName: string | null;
  ipAddress: string | null;
  outcome: string;
  actionPayload: string | null;
  resourceType: string | null;
  resourceId: string | null;
  fileHash: string | null;
  rowSignature: string | null;
  previousRowSignature: string | null;
  chainVerified: boolean | null;
}

/** Representación de serie documental para vistas de detalle y catálogo local de respaldo. */
export interface DocumentSeriesItem {
  seriesId: string;
  documentSeriesId?: string;
  seriesCode: string;
  name: string;
  description: string;
  documentaryValue: DocumentaryValue;
  documentaryValueLabel: string;
  retentionYears?: number;
  retentionYearsLabel: string;
  retentionDetail: string;
  associatedExpedientsCount: number;
  sidebarGroupLabel: string;
}

export interface VirtualExpedientSummary {
  expedientId?: string;
  expedientCode: string;
  title: string;
  description?: string;
  departmentId: number;
  status: 'ACTIVE' | 'IN_REVIEW' | 'COMPLETED';
  confidentialityLevel?: DocumentConfidentiality;
  seriesCode?: string;
  seriesName?: string;
  retentionExpiryDate?: string;
}

export interface SidebarSeriesItem {
  seriesCode: string;
  label: string;
  departmentId: number;
}
