import { useQueryClient } from '@tanstack/react-query';
import { AlertCircle, CheckCircle2, FolderPlus, X } from 'lucide-react';
import React, { useState } from 'react';
import { ApiError } from '../../../core/api/apiError';
import { CONFIDENTIALITY_META } from '../../../core/auth/policyCatalog';
import { useAuthorizationPolicy } from '../../../core/auth/useAuthorizationPolicy';
import type { DocumentSeriesItem } from '../../documents/types/documents.types';
import type { ConfidentialityLevel } from '../../iam/types/iam.types';
import { organizationQueryKeys } from '../hooks/useOrganizationQueries';
import { organizationService } from '../services/organizationService';
import type { ExpedientResource } from '../types/organization.types';

/**
 * Props del modal de apertura de expediente {@link NewExpedientModal}.
 */
interface NewExpedientModalProps {
  isOpen: boolean;
  department: {
    departmentId?: number;
    name: string;
  };
  seriesList: DocumentSeriesItem[];
  initialSeriesCode?: string;
  onClose: () => void;
  onCreated?: (expedient: ExpedientResource) => void;
}

/**
 * Modal para crear un nuevo expediente institucional dentro de una serie documental (`POST /api/v1/expedients`).
 * Filtra los niveles de confidencialidad seleccionables según el perfil ABAC del trabajador
 * e invalida las cachés organizacionales tras su creación.
 */
export const NewExpedientModal: React.FC<NewExpedientModalProps> = ({
  isOpen,
  department,
  seriesList,
  initialSeriesCode,
  onClose,
  onCreated,
}) => {
  const queryClient = useQueryClient();
  const policy = useAuthorizationPolicy();

  const [selectedSeriesCode, setSelectedSeriesCode] = useState(
    initialSeriesCode || seriesList[0]?.seriesCode || ''
  );
  const [code, setCode] = useState(() => {
    return `EXP-2026-${String(Math.floor(15 + Math.random() * 80)).padStart(3, '0')}`;
  });
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [confidentialityLevel, setConfidentialityLevel] =
    useState<ConfidentialityLevel>('INTERNAL');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const allowedLevels =
    policy.allowedConfidentialityLevels.length > 0
      ? policy.allowedConfidentialityLevels
      : (['PUBLIC', 'INTERNAL'] as ConfidentialityLevel[]);

  const selectedSeries =
    seriesList.find((s) => s.seriesCode === selectedSeriesCode) || seriesList[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSeries) {
      setErrorMsg('Seleccione una serie documental para registrar el expediente.');
      return;
    }

    const targetSeriesId = selectedSeries.documentSeriesId || selectedSeries.seriesId;
    if (!targetSeriesId) {
      setErrorMsg('La serie documental seleccionada no cuenta con un identificador válido.');
      return;
    }

    setErrorMsg(null);
    setSuccessMsg(null);
    setIsSubmitting(true);

    try {
      const createdExpedient = await organizationService.createExpedient({
        documentSeriesId: targetSeriesId,
        code: code.trim() || undefined,
        title: title.trim(),
        description: description.trim(),
        confidentialityLevel,
      });

      await queryClient.invalidateQueries({
        queryKey: organizationQueryKeys.all,
      });

      setSuccessMsg(
        `Expediente ${createdExpedient.code} ("${createdExpedient.title}") creado correctamente.`
      );
      onCreated?.(createdExpedient);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMsg(err.userMessage);
      } else if (err instanceof Error) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg('No se pudo crear el expediente. Verifique los datos ingresados.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-expedient-title"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[540px] rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center">
              <FolderPlus className="w-4 h-4" aria-hidden="true" />
            </span>
            <div>
              <h2 id="new-expedient-title" className="text-[15px] font-bold text-slate-900">
                Crear Nuevo Expediente
              </h2>
              <p className="text-[11.5px] text-slate-500">{department.name}</p>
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

          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
              Serie Documental *
            </label>
            <select
              value={selectedSeries?.seriesCode ?? selectedSeriesCode}
              onChange={(e) => setSelectedSeriesCode(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 bg-white focus:border-blue-500 outline-none"
            >
              {seriesList.map((s) => (
                <option key={s.seriesCode} value={s.seriesCode}>
                  {s.seriesCode} — {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                Código de Expediente
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="EXP-2026-015"
                className="w-full h-10 px-3 rounded-lg border border-slate-200 font-mono text-[13px] text-slate-800 focus:border-blue-500 outline-none"
              />
            </div>

            <div>
              <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
                Nivel de Acceso *
              </label>
              <select
                value={confidentialityLevel}
                onChange={(e) =>
                  setConfidentialityLevel(e.target.value as ConfidentialityLevel)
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
              Título del Expediente *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej. Incorporación de Personal Técnico 2026"
              className="w-full h-10 px-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none"
            />
          </div>

          <div>
            <label className="block text-[12px] font-semibold text-slate-700 mb-1.5">
              Descripción / Asunto *
            </label>
            <textarea
              required
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Ej. Documentación de ingreso, evaluación y contrato de trabajo."
              className="w-full p-3 rounded-lg border border-slate-200 text-[13px] text-slate-800 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 outline-none resize-none"
            />
          </div>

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
              disabled={isSubmitting}
              className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-[12.5px] font-semibold cursor-pointer"
            >
              {isSubmitting ? 'Registrando Expediente...' : 'Crear Expediente'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
