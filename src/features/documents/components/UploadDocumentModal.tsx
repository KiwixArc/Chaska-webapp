import { useQueryClient } from '@tanstack/react-query';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  FileUp,
  Info,
  Upload,
  X,
} from 'lucide-react';
import React, { useRef, useState } from 'react';
import { ApiError } from '../../../core/api/apiError';
import { CONFIDENTIALITY_META } from '../../../core/auth/policyCatalog';
import { useAuthorizationPolicy } from '../../../core/auth/useAuthorizationPolicy';
import type { ConfidentialityLevel } from '../../iam/types/iam.types';
import { organizationQueryKeys } from '../../organization/hooks/useOrganizationQueries';
import type { ExpedientResource } from '../../organization/types/organization.types';
import { recordDocumentService } from '../services/recordDocumentService';
import type {
  DocumentConfidentiality,
  DocumentVersionResource,
  RecordDocumentResource,
} from '../types/documents.types';
import { toAssignedDocumentItem } from '../utils/documentMappers';
import { recordRecentDocument } from '../utils/recentDocumentsStorage';

/**
 * Metadatos mínimos de un documento existente cuando {@link UploadDocumentModal}
 * opera en modo carga de nueva versión (`POST /api/v1/documents/{documentId}/versions`).
 */
export interface VersionUploadTarget {
  documentId: string;
  documentCode: string;
  title: string;
  currentVersionNumber: number;
  confidentiality: DocumentConfidentiality;
  expedientId?: string;
}

/**
 * Props del modal de carga de documentos PDF y nuevas versiones {@link UploadDocumentModal}.
 */
interface UploadDocumentModalProps {
  isOpen: boolean;
  expedient?: ExpedientResource | null;
  existingDocument?: RecordDocumentResource | null;
  versionTarget?: VersionUploadTarget | null;
  onClose: () => void;
  onUploaded?: (createdVersion?: DocumentVersionResource) => void;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function isPdfFile(file: File): boolean {
  return (
    file.type === 'application/pdf' ||
    file.name.toLowerCase().endsWith('.pdf')
  );
}

/**
 * Modal dual para registrar un nuevo documento PDF dentro de un expediente o subir una nueva versión
 * inmutable de un documento existente.
 *
 * Restringe los niveles de confidencialidad seleccionables según `policy.allowedConfidentialityLevels`,
 * valida formato PDF no vacío (Drag & Drop o selector), envía `multipart/form-data` con cabecera
 * ABAC `X-Target-Sensitivity` e invalida las cachés de React Query y documentos recientes.
 */
export const UploadDocumentModal: React.FC<UploadDocumentModalProps> = ({
  isOpen,
  expedient = null,
  existingDocument = null,
  versionTarget = null,
  onClose,
  onUploaded,
}) => {
  if (!isOpen) return null;

  const resolvedVersionTarget: VersionUploadTarget | null =
    versionTarget ??
    (existingDocument
      ? {
          documentId: existingDocument.documentId,
          documentCode: existingDocument.documentCode,
          title: existingDocument.metadata?.title || existingDocument.documentCode,
          currentVersionNumber: existingDocument.currentVersionNumber,
          confidentiality: existingDocument.confidentiality,
          expedientId: existingDocument.expedientId,
        }
      : null);

  if (!expedient && !resolvedVersionTarget) {
    return null;
  }

  return (
    <UploadDocumentModalContent
      key={`${expedient?.expedientId ?? 'noexp'}-${resolvedVersionTarget?.documentId ?? 'new'}`}
      expedient={expedient}
      resolvedVersionTarget={resolvedVersionTarget}
      onClose={onClose}
      onUploaded={onUploaded}
    />
  );
};

interface UploadDocumentModalContentProps {
  expedient: ExpedientResource | null;
  resolvedVersionTarget: VersionUploadTarget | null;
  onClose: () => void;
  onUploaded?: (createdVersion?: DocumentVersionResource) => void;
}

const UploadDocumentModalContent: React.FC<UploadDocumentModalContentProps> = ({
  expedient,
  resolvedVersionTarget,
  onClose,
  onUploaded,
}) => {
  const queryClient = useQueryClient();
  const policy = useAuthorizationPolicy();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const isNewVersionMode = Boolean(resolvedVersionTarget);

  const allowedLevels: DocumentConfidentiality[] =
    policy.allowedConfidentialityLevels.length > 0
      ? policy.allowedConfidentialityLevels
      : ['PUBLIC', 'INTERNAL'];

  const resolveDefaultConfidentiality = (): ConfidentialityLevel => {
    const preferred = resolvedVersionTarget
      ? resolvedVersionTarget.confidentiality
      : expedient?.confidentialityLevel ?? allowedLevels[0];
    return allowedLevels.includes(preferred) ? preferred : allowedLevels[0];
  };

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [title, setTitle] = useState('');
  const [documentCode, setDocumentCode] = useState('');
  const [semanticSummary, setSemanticSummary] = useState('');
  const [confidentiality, setConfidentiality] = useState<ConfidentialityLevel>(
    resolveDefaultConfidentiality
  );
  const [isDragging, setIsDragging] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleFilePicked = (file: File | null) => {
    setErrorMsg(null);
    if (!file) return;
    if (!isPdfFile(file)) {
      setErrorMsg('Solo se permiten archivos en formato PDF (.pdf).');
      return;
    }
    if (file.size === 0) {
      setErrorMsg('El archivo PDF seleccionado está vacío.');
      return;
    }
    setSelectedFile(file);
    if (!isNewVersionMode && !title.trim()) {
      const baseName = file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').trim();
      if (baseName) {
        setTitle(baseName);
      }
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    handleFilePicked(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setErrorMsg('Debe seleccionar un archivo PDF válido.');
      return;
    }
    if (!isNewVersionMode && !title.trim()) {
      setErrorMsg('Ingrese un título descriptivo para el documento.');
      return;
    }
    if (!isNewVersionMode && !expedient) {
      setErrorMsg('Expediente no especificado para registrar el documento.');
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);

    try {
      let createdVersion: DocumentVersionResource | undefined;
      const targetExpedientId =
        expedient?.expedientId ?? resolvedVersionTarget?.expedientId;

      if (resolvedVersionTarget) {
        createdVersion = await recordDocumentService.uploadNewVersion(
          resolvedVersionTarget.documentId,
          selectedFile,
          confidentiality
        );
        try {
          const freshDoc = await recordDocumentService.getDocumentById(
            resolvedVersionTarget.documentId
          );
          recordRecentDocument(toAssignedDocumentItem(freshDoc));
        } catch {
          // Mantener flujo normal si falla la consulta auxiliar
        }
        setSuccessMsg(
          `Versión v${createdVersion.versionNumber} de ${resolvedVersionTarget.documentCode} cargada correctamente.`
        );
      } else if (expedient) {
        const createdDoc = await recordDocumentService.uploadDocument({
          file: selectedFile,
          expedientId: expedient.expedientId,
          title: title.trim(),
          documentCode: documentCode.trim() || undefined,
          semanticSummary: semanticSummary.trim() || undefined,
          confidentiality,
        });
        recordRecentDocument(toAssignedDocumentItem(createdDoc));
        setSuccessMsg(
          `Documento ${createdDoc.documentCode} ("${createdDoc.metadata?.title || title.trim()}") registrado correctamente.`
        );
      }

      const invalidations: Promise<unknown>[] = [
        queryClient.invalidateQueries({ queryKey: organizationQueryKeys.all }),
        queryClient.invalidateQueries({ queryKey: ['dashboard-documents'] }),
      ];

      if (targetExpedientId) {
        invalidations.push(
          queryClient.invalidateQueries({
            queryKey: organizationQueryKeys.expedientDocuments(targetExpedientId),
          })
        );
      }

      if (resolvedVersionTarget) {
        invalidations.push(
          queryClient.invalidateQueries({
            queryKey: ['document-versions', resolvedVersionTarget.documentId],
          }),
          queryClient.invalidateQueries({
            queryKey: ['document-viewer-summary', resolvedVersionTarget.documentId],
          }),
          queryClient.invalidateQueries({
            queryKey: ['document-pdf-blob', resolvedVersionTarget.documentId],
          }),
          queryClient.invalidateQueries({
            queryKey: ['record-document', resolvedVersionTarget.documentId],
          })
        );
      }

      await Promise.all(invalidations);
      onUploaded?.(createdVersion);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMsg(err.userMessage);
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('No se pudo subir el documento PDF. Inténtelo nuevamente.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-doc-modal-title"
      className="fixed inset-0 z-[60] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[560px] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center">
              <FileUp className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="upload-doc-modal-title" className="text-[15px] font-bold text-slate-900">
                {isNewVersionMode
                  ? `Subir Nueva Versión PDF (v${(resolvedVersionTarget?.currentVersionNumber ?? 0) + 1})`
                  : 'Subir Documento PDF al Expediente'}
              </h2>
              <p className="text-[11.5px] text-slate-500">
                {isNewVersionMode
                  ? `${resolvedVersionTarget?.documentCode ?? ''} — ${resolvedVersionTarget?.title ?? ''}`
                  : `${expedient?.code ?? ''} — ${expedient?.title ?? ''}`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          <div className="rounded-xl bg-blue-50/80 border border-blue-200/80 px-3.5 py-2.5 text-[12px] text-blue-900 flex items-start gap-2">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              {isNewVersionMode
                ? 'La nueva versión se conservará de forma independiente en la bóveda institucional sin sobrescribir las versiones anteriores.'
                : 'Puedes subir cualquier archivo PDF válido; no es obligatorio que el documento tenga firmas electrónicas.'}
            </span>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-[12px] text-rose-800 flex items-start gap-2">
              <AlertCircle
                className="w-4 h-4 text-rose-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-[12px] text-emerald-900 flex items-start gap-2">
              <CheckCircle2
                className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Zona de carga Drag & Drop */}
          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
              Archivo PDF *
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors cursor-pointer ${
                isDragging
                  ? 'border-blue-500 bg-blue-50/70'
                  : selectedFile
                    ? 'border-emerald-300 bg-emerald-50/50'
                    : 'border-slate-300 hover:border-blue-400 bg-slate-50/70'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => handleFilePicked(e.target.files?.[0] ?? null)}
                className="hidden"
              />

              {selectedFile ? (
                <div className="flex items-center justify-center gap-3 text-left">
                  <span className="w-10 h-10 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <div className="text-[13px] font-bold text-slate-900 truncate max-w-[340px]">
                      {selectedFile.name}
                    </div>
                    <div className="text-[11.5px] text-slate-500">
                      {formatFileSize(selectedFile.size)} · Haz clic para cambiar el archivo
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Upload
                    className="w-6 h-6 text-slate-400 mx-auto"
                    aria-hidden="true"
                  />
                  <div className="text-[13px] font-semibold text-slate-700">
                    Arrastra tu archivo PDF aquí o haz clic para seleccionarlo
                  </div>
                  <div className="text-[11.5px] text-slate-500">
                    Formato admitido: PDF (.pdf)
                  </div>
                </div>
              )}
            </div>
          </div>

          {!isNewVersionMode && (
            <>
              <div>
                <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                  Título del Documento *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Contrato Laboral de Especialista 2026"
                  className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                    Código de Documento
                  </label>
                  <input
                    type="text"
                    value={documentCode}
                    onChange={(e) => setDocumentCode(e.target.value)}
                    placeholder="Opcional (auto-generado)"
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 font-mono text-[12.5px] text-slate-800 focus:border-blue-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                    Nivel de Acceso *
                  </label>
                  <select
                    value={confidentiality}
                    onChange={(e) =>
                      setConfidentiality(e.target.value as ConfidentialityLevel)
                    }
                    className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 bg-white focus:border-blue-500 outline-none"
                  >
                    {allowedLevels.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        {CONFIDENTIALITY_META[lvl].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                  Resumen / Descripción (Opcional)
                </label>
                <textarea
                  rows={2}
                  value={semanticSummary}
                  onChange={(e) => setSemanticSummary(e.target.value)}
                  placeholder="Breve descripción del contenido o finalidad del documento."
                  className="w-full p-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none resize-none"
                />
              </div>
            </>
          )}

          {isNewVersionMode && (
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                Nivel de Acceso de la Nueva Versión
              </label>
              <select
                value={confidentiality}
                onChange={(e) =>
                  setConfidentiality(e.target.value as ConfidentialityLevel)
                }
                className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 bg-white focus:border-blue-500 outline-none"
              >
                {allowedLevels.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {CONFIDENTIALITY_META[lvl].label}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[12.5px] font-semibold text-slate-700 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting || !selectedFile}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {isSubmitting
                  ? 'Subiendo PDF...'
                  : isNewVersionMode
                    ? 'Subir Nueva Versión'
                    : 'Subir Documento PDF'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
