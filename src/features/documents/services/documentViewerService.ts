import { apiClient } from '../../../core/api/apiClient';
import { ApiError } from '../../../core/api/apiError';
import type { ResourceSensitivity } from '../../iam/types/iam.types';
import type {
  CreateSignatureSlotRequest,
  DocumentConfidentiality,
  DocumentSignatureStatusResponse,
  DocumentTraceabilityEventResource,
  DocumentVersionResource,
  DocumentViewerSummaryResponse,
  DocumentViewerSummaryResource,
  EligibleSignerResource,
  PrepareDigitalSignatureRequest,
  PreparedDigitalSignatureResponse,
  RegisterDigitalSignatureRequest,
  RejectSignatureSlotRequest,
} from '../types/documents.types';

export type {
  CreateSignatureSlotRequest,
  DocumentSignatureStatusResponse,
  DocumentTraceabilityEventResource,
  DocumentViewerSummaryResponse,
  EligibleSignerResource,
  PrepareDigitalSignatureRequest,
  PreparedDigitalSignatureResponse,
  RegisterDigitalSignatureRequest,
  RejectSignatureSlotRequest,
};

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Verifica si una cadena posee formato UUID v4/canónico válido para identificadores de documento.
 */
export function isUuid(value: string | undefined | null): value is string {
  return Boolean(value && UUID_REGEX.test(value.trim()));
}

function toResourceSensitivity(
  confidentiality?: DocumentConfidentiality
): ResourceSensitivity | undefined {
  return confidentiality;
}

function normalizeBlobApiError(err: unknown): never {
  if (err instanceof ApiError) {
    const isGenericFallback =
      err.userMessage === 'Error al procesar la solicitud en el servidor.';

    if (isGenericFallback) {
      if (err.status === 428) {
        throw new ApiError({
          status: 428,
          userMessage:
            'Este documento restringido requiere confirmar su PIN en su DNIe para poder visualizarlo.',
          timestamp: err.timestamp,
        });
      }
      if (err.status === 403) {
        throw new ApiError({
          status: 403,
          userMessage:
            'No cuenta con autorización para acceder al contenido de este documento.',
          timestamp: err.timestamp,
        });
      }
      if (err.status === 404) {
        throw new ApiError({
          status: 404,
          userMessage:
            'No se encontró el archivo del documento solicitado.',
          timestamp: err.timestamp,
        });
      }
      if (err.status === 409) {
        throw new ApiError({
          status: 409,
          userMessage:
            'Se detectó una inconsistencia al verificar la integridad del archivo.',
          timestamp: err.timestamp,
        });
      }
    }
    throw err;
  }
  throw err;
}

/**
 * Servicio REST para el visor documental, verificación de integridad multicapa y flujo de firma PAdES-LTV.
 *
 * Todas las operaciones propagan `targetSensitivity` (`X-Target-Sensitivity`) hacia `apiClient`
 * para activar las políticas ABAC y el reintento automático Step-Up PIN (HTTP 428) en documentos `RESTRICTED`.
 */
export const documentViewerService = {
  /** Lista las versiones físicas de un documento (`GET /api/v1/documents/{documentId}/versions`). */
  async getDocumentVersions(
    documentId: string,
    confidentiality?: DocumentConfidentiality
  ): Promise<DocumentVersionResource[]> {
    const response = await apiClient.get<DocumentVersionResource[]>(
      `/api/v1/documents/${documentId}/versions`,
      {
        targetSensitivity: toResourceSensitivity(confidentiality),
      }
    );
    return response.data;
  },

  /** Obtiene el resumen de firmas, validez, certificado, TSA e integridad (`GET /api/v1/document-versions/{versionId}/viewer-summary`). */
  async getViewerSummary(
    versionId: string,
    certificatePem?: string,
    confidentiality?: DocumentConfidentiality
  ): Promise<DocumentViewerSummaryResource> {
    const response = await apiClient.get<DocumentViewerSummaryResource>(
      `/api/v1/document-versions/${versionId}/viewer-summary`,
      {
        params: certificatePem ? { certificatePem } : undefined,
        targetSensitivity: toResourceSensitivity(confidentiality),
      }
    );
    return response.data;
  },

  /** Descarga el flujo binario PDF para visualización embebida o descarga directa (`GET /api/v1/documents/{documentId}/versions/{versionId}/content`). */
  async getDocumentContentBlob(
    documentId: string,
    versionId: string,
    download = false,
    confidentiality?: DocumentConfidentiality
  ): Promise<Blob> {
    try {
      const response = await apiClient.get<Blob>(
        `/api/v1/documents/${documentId}/versions/${versionId}/content`,
        {
          params: { download },
          responseType: 'blob',
          headers: {
            Accept: 'application/pdf, application/json',
          },
          targetSensitivity: toResourceSensitivity(confidentiality),
        }
      );
      return response.data;
    } catch (err) {
      return normalizeBlobApiError(err);
    }
  },

  /** Lista colaboradores elegibles para asignar espacios de firma (`GET /api/v1/document-versions/{versionId}/eligible-signers`). */
  async getEligibleSigners(
    versionId: string,
    confidentiality?: DocumentConfidentiality
  ): Promise<EligibleSignerResource[]> {
    const response = await apiClient.get<EligibleSignerResource[]>(
      `/api/v1/document-versions/${encodeURIComponent(versionId)}/eligible-signers`,
      {
        targetSensitivity: toResourceSensitivity(confidentiality),
      }
    );
    return Array.isArray(response.data) ? response.data : [];
  },

  /** Crea un espacio de firma (`SignatureSlot`) en una versión (`POST /api/v1/document-versions/{versionId}/signature-slots`). */
  async createSignatureSlot(
    versionId: string,
    payload: CreateSignatureSlotRequest,
    confidentiality?: DocumentConfidentiality
  ): Promise<DocumentSignatureStatusResponse> {
    const response = await apiClient.post<DocumentSignatureStatusResponse>(
      `/api/v1/document-versions/${encodeURIComponent(versionId)}/signature-slots`,
      payload,
      {
        targetSensitivity: toResourceSensitivity(confidentiality),
      }
    );
    return response.data;
  },

  /**
   * Prepara el digest PAdES-BASELINE-LT (`ETSI.CAdES.detached`) de la versión antes de invocar al chip DNIe vía `KILLAgent`
   * (`POST /api/v1/document-versions/{versionId}/signatures/prepare`).
   *
   * Contrato M3 Fail-Closed: exige `signerCertificatePem` obligatorio para garantizar que el 100%
   * de las firmas emitidas utilicen `ETSI.CAdES.detached` sin caída a `adbe.pkcs7.detached`.
   */
  async prepareDigitalSignature(
    versionId: string,
    payload: PrepareDigitalSignatureRequest,
    confidentiality?: DocumentConfidentiality
  ): Promise<PreparedDigitalSignatureResponse> {
    const normalizedPem = payload.signerCertificatePem?.trim();
    if (!normalizedPem) {
      throw new Error(
        'No se pudo recuperar el certificado de firma digital (No Repudio) de su DNIe 3.0. Verifique que el certificado de firma esté activo en su tarjeta e inténtelo nuevamente.'
      );
    }
    const response = await apiClient.post<PreparedDigitalSignatureResponse>(
      `/api/v1/document-versions/${encodeURIComponent(versionId)}/signatures/prepare`,
      {
        ...payload,
        signerCertificatePem: normalizedPem,
      },
      {
        targetSensitivity: toResourceSensitivity(confidentiality),
      }
    );
    return response.data;
  },

  /** Registra el criptograma PKCS#11 y certificado X.509 firmados por `KILLAgent` (`POST .../signatures`). */
  async executeDigitalSignature(
    versionId: string,
    payload: RegisterDigitalSignatureRequest,
    confidentiality?: DocumentConfidentiality
  ): Promise<DocumentViewerSummaryResponse> {
    const response = await apiClient.post<DocumentViewerSummaryResponse>(
      `/api/v1/document-versions/${encodeURIComponent(versionId)}/signatures`,
      payload,
      {
        targetSensitivity: toResourceSensitivity(confidentiality),
      }
    );
    return response.data;
  },

  /** Rechaza un espacio de firma pendiente registrando el motivo en auditoría (`POST .../signature-slots/{slotId}/reject`). */
  async rejectSignatureSlot(
    versionId: string,
    slotId: string,
    payload: RejectSignatureSlotRequest,
    confidentiality?: DocumentConfidentiality
  ): Promise<DocumentSignatureStatusResponse> {
    const response = await apiClient.post<DocumentSignatureStatusResponse>(
      `/api/v1/document-versions/${encodeURIComponent(versionId)}/signature-slots/${encodeURIComponent(slotId)}/reject`,
      payload,
      {
        targetSensitivity: toResourceSensitivity(confidentiality),
      }
    );
    return response.data;
  },

  /** Obtiene la línea de tiempo forense de trazabilidad del documento (`GET /api/v1/documents/{documentId}/audit-trail`). */
  async getDocumentAuditTrail(
    documentId: string,
    confidentiality?: DocumentConfidentiality,
    limit = 200
  ): Promise<DocumentTraceabilityEventResource[]> {
    const response = await apiClient.get<DocumentTraceabilityEventResource[]>(
      `/api/v1/documents/${encodeURIComponent(documentId)}/audit-trail`,
      {
        params: { limit },
        targetSensitivity: toResourceSensitivity(confidentiality),
      }
    );
    return Array.isArray(response.data) ? response.data : [];
  },
};
