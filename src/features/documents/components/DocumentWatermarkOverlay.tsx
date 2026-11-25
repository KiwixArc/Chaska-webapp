import React, { useMemo } from 'react';
import type { DocumentConfidentiality } from '../types/documents.types';

/**
 * Props de la capa de marca de agua dinámica {@link DocumentWatermarkOverlay}.
 */
interface DocumentWatermarkOverlayProps {
  fullName: string;
  username: string;
  documentNumber: string;
  documentCode: string;
  expedientCode?: string;
  confidentiality: DocumentConfidentiality;
}

const WATERMARK_PREFIX: Record<DocumentConfidentiality, string> = {
  PUBLIC: 'USO INSTITUCIONAL',
  INTERNAL: 'USO INTERNO',
  CONFIDENTIAL: 'CONFIDENCIAL',
  RESTRICTED: 'RESTRINGIDO',
};

/**
 * Capa visual no interactiva (`pointer-events-none`) superpuesta sobre el visor PDF.
 * Proyecta una grilla diagonal con nivel de confidencialidad, nombre completo, DNI del lector,
 * marca temporal local y código del documento/expediente para disuadir capturas o filtraciones.
 */
export const DocumentWatermarkOverlay: React.FC<DocumentWatermarkOverlayProps> = ({
  fullName,
  username,
  documentNumber,
  documentCode,
  expedientCode,
  confidentiality,
}) => {
  const watermarkText = useMemo(() => {
    const now = new Date();
    const formattedTime = now.toLocaleString('es-PE', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
    const actor = fullName?.trim() || username?.trim() || 'Usuario autenticado';
    const dni = documentNumber?.trim() || '---';
    const codePart = expedientCode ? `${documentCode} (${expedientCode})` : documentCode;

    return `${WATERMARK_PREFIX[confidentiality]} • ${actor} • DNI ${dni} • ${formattedTime} • ${codePart}`;
  }, [fullName, username, documentNumber, documentCode, expedientCode, confidentiality]);

  const rows = useMemo(() => Array.from({ length: 10 }, (_, idx) => idx), []);
  const cols = useMemo(() => Array.from({ length: 3 }, (_, idx) => idx), []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none select-none absolute inset-0 z-20 overflow-hidden flex flex-col justify-between py-6"
    >
      {rows.map((row) => (
        <div
          key={row}
          className={`flex items-center justify-around gap-10 whitespace-nowrap -rotate-[26deg] ${
            row % 2 === 0 ? '-translate-x-10' : 'translate-x-10'
          }`}
        >
          {cols.map((col) => (
            <span
              key={`${row}-${col}`}
              className="text-[11px] font-semibold tracking-wider uppercase text-slate-900/[0.11] drop-shadow-[0_0_1px_rgba(255,255,255,0.45)]"
            >
              {watermarkText}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
};
