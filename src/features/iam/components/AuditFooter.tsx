import React from 'react';
import { useAuth } from '../../../core/auth/AuthProvider';
import { useKillAgent } from '../../../core/hardware/KillAgentProvider';

/**
 * Pie de página institucional limpio con telemetría discreta de lector e IP cuando aplica.
 */
export const AuditFooter: React.FC = () => {
  const { session } = useAuth();
  const { hardwareStatus } = useKillAgent();

  const readerName = hardwareStatus.readerName || session?.readerName || null;
  const sessionIp = session?.clientIpAddress || null;

  return (
    <footer className="w-full py-5 px-4 text-center select-none space-y-1">
      <p className="text-[11px] font-normal text-slate-400 tracking-tight">
        Plataforma Institucional Ch'asca • Acceso Seguro y Auditado
      </p>
      {(readerName || sessionIp) && (
        <p className="text-[10.5px] font-mono text-slate-400/90">
          {[
            readerName ? `Lector: ${readerName}` : null,
            sessionIp ? `IP: ${sessionIp}` : null,
          ]
            .filter(Boolean)
            .join(' • ')}
        </p>
      )}
    </footer>
  );
};
