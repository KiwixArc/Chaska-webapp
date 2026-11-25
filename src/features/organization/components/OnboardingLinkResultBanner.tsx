import { Check, Clock, Copy, ExternalLink, Link2 } from 'lucide-react';
import React, { useState } from 'react';
import type { AccountOnboardingInvitationResource } from '../types/organization.types';
import {
  buildOnboardingUrl,
  formatInvitationExpiry,
} from '../utils/onboardingUtils';

/**
 * Props del banner de resultado de invitación {@link OnboardingLinkResultBanner}.
 */
interface OnboardingLinkResultBannerProps {
  invitation: AccountOnboardingInvitationResource;
}

/**
 * Banner reutilizable que presenta la URL única de auto-activación de cuenta (vigencia 12 horas)
 * emitida por RR.HH., junto con botón de copiado al portapapeles (con fallback clásico) y enlace directo.
 */
export const OnboardingLinkResultBanner: React.FC<OnboardingLinkResultBannerProps> = ({
  invitation,
}) => {
  const [copied, setCopied] = useState(false);
  const fullUrl = buildOnboardingUrl(invitation.onboardingPath);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback para navegadores sin permiso Clipboard API
      const input = document.createElement('input');
      input.value = fullUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    }
  };

  return (
    <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-4 text-left space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-[12px] font-bold text-blue-900">
          <Link2 className="w-4 h-4 text-blue-600 shrink-0" aria-hidden="true" />
          <span>Enlace Único de Incorporación (Vigencia 12 Horas)</span>
        </div>
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-amber-900 text-[10.5px] font-bold">
          <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Expira: {formatInvitationExpiry(invitation.expiresAt)}</span>
        </span>
      </div>

      <p className="text-[12px] text-slate-600 leading-relaxed">
        Comparta este enlace privado con <strong>{invitation.fullName}</strong> para que
        cree su propio <strong>usuario y contraseña</strong>. Una vez completado o
        transcurridas las 12 horas, el enlace quedará inhabilitado.
      </p>

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
        <input
          type="text"
          readOnly
          value={fullUrl}
          onClick={(e) => e.currentTarget.select()}
          aria-label="Enlace de activación de 12 horas"
          className="flex-1 h-10 px-3 rounded-lg border border-blue-200 bg-white font-mono text-[11.5px] text-slate-800 outline-none select-all"
        />
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className={`h-10 px-4 rounded-lg text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              copied
                ? 'bg-emerald-600 text-white'
                : 'bg-blue-600 hover:bg-blue-700 text-white'
            }`}
          >
            {copied ? (
              <>
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>Enlace Copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" aria-hidden="true" />
                <span>Copiar Enlace</span>
              </>
            )}
          </button>

          <a
            href={invitation.onboardingPath}
            target="_blank"
            rel="noopener noreferrer"
            title="Abrir vista de activación en nueva pestaña"
            className="h-10 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <ExternalLink className="w-4 h-4 text-slate-500" aria-hidden="true" />
            <span className="hidden sm:inline">Abrir</span>
          </a>
        </div>
      </div>
    </div>
  );
};
