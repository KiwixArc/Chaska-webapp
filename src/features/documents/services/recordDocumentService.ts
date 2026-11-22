import { apiClient } from '../../../core/api/apiClient';
import type {
  DocumentConfidentiality,
  DocumentVersionResource,
  RecordDocumentResource,
  UploadDocumentPayload,
  UploadNewVersionPayload,
} from '../types/documents.types';

/**
 * Servicio REST de Documentos y Versiones PDF (RecordDocuments & MinIO WORM)
 */
async function uploadNewVersion(
  payload: UploadNewVersionPayload
): Promise<DocumentVersionResource>;
async function uploadNewVersion(
  documentId: string,
  file: File,
  confidentiality?: DocumentConfidentiality
): Promise<DocumentVersionResource>;
async function uploadNewVersion(
  payloadOrDocumentId: UploadNewVersionPayload | string,
  fileArg?: File,
  confidentialityArg?: DocumentConfidentiality
): Promise<DocumentVersionResource> {
  const documentId =
    typeof payloadOrDocumentId === 'string'
      ? payloadOrDocumentId
      : payloadOrDocumentId.documentId;
  const file =
    typeof payloadOrDocumentId === 'string' ? fileArg! : payloadOrDocumentId.file;
  const confidentiality =
    typeof payloadOrDocumentId === 'string'
      ? confidentialityArg
      : payloadOrDocumentId.confidentiality;

  const formData = new FormData();
  formData.append('file', file);
  if (confidentiality) {
    formData.append('confidentiality', confidentiality);
  }

  const { data } = await apiClient.post<DocumentVersionResource>(
    `/api/v1/documents/${encodeURIComponent(documentId)}/versions`,
    formData,
    {
      targetSensitivity: confidentiality,
    }
  );
  return data;
}

export const recordDocumentService = {
  /**
   * Lista los documentos asociados a un expediente o departamento (GET /api/v1/documents)
   */
  async getDocuments(params?: {
    expedientId?: string;
    departmentId?: number;
  }): Promise<RecordDocumentResource[]> {
    const queryParams: Record<string, string | number> = {};
    if (params?.expedientId) {
      queryParams.expedientId = params.expedientId;
    }
    if (params?.departmentId) {
      queryParams.departmentId = params.departmentId;
    }

    const { data } = await apiClient.get<RecordDocumentResource[]>('/api/v1/documents', {
      params: Object.keys(queryParams).length > 0 ? queryParams : undefined,
    });
    return Array.isArray(data) ? data : [];
  },

  /**
   * Obtiene el detalle de un documento específico (GET /api/v1/documents/{documentId})
   */
  async getDocumentById(documentId: string): Promise<RecordDocumentResource> {
    const { data } = await apiClient.get<RecordDocumentResource>(
      `/api/v1/documents/${encodeURIComponent(documentId)}`
    );
    return data;
  },

  /**
   * Lista las versiones físicas inmutables de un documento (GET /api/v1/documents/{documentId}/versions)
   */
  async getDocumentVersions(
    documentId: string,
    confidentiality?: DocumentConfidentiality
  ): Promise<DocumentVersionResource[]> {
    const { data } = await apiClient.get<DocumentVersionResource[]>(
      `/api/v1/documents/${encodeURIComponent(documentId)}/versions`,
      {
        targetSensitivity: confidentiality,
      }
    );
    return Array.isArray(data) ? data : [];
  },

  /**
   * Sube un nuevo archivo PDF a un expediente abierto (POST /api/v1/documents)
   */
  async uploadDocument(payload: UploadDocumentPayload): Promise<RecordDocumentResource> {
    const formData = new FormData();
    formData.append('file', payload.file);
    formData.append('expedientId', payload.expedientId);
    formData.append('title', payload.title);

    if (payload.documentCode && payload.documentCode.trim()) {
      formData.append('documentCode', payload.documentCode.trim());
    }
    if (payload.semanticSummary && payload.semanticSummary.trim()) {
      formData.append('semanticSummary', payload.semanticSummary.trim());
    }
    if (payload.confidentiality) {
      formData.append('confidentiality', payload.confidentiality);
    }

    const { data } = await apiClient.post<RecordDocumentResource>(
      '/api/v1/documents',
      formData,
      {
        targetSensitivity: payload.confidentiality,
      }
    );
    return data;
  },

  /**
   * Sube una nueva versión PDF de un documento existente (POST /api/v1/documents/{documentId}/versions)
   */
  uploadNewVersion,
};

export const documentsService = recordDocumentService;
