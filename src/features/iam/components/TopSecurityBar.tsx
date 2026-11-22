import React from 'react';

/**
 * Barra superior institucional limpia y elegante.
 */
export const TopSecurityBar: React.FC = () => {
  return (
    <header className="w-full max-w-[1160px] mx-auto pt-6 pb-2 px-6 sm:px-12 flex items-center justify-between select-none">
      {/* Indicador izquierdo: ONG */}
      <div className="flex items-center gap-2">
        <span
          className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block shrink-0 shadow-sm shadow-emerald-500/40"
          aria-hidden="true"
        />
        <span className="text-[13px] font-bold tracking-tight text-slate-700">ONG</span>
      </div>

      {/* Indicador derecho: Candado con estado de conexión segura */}
      <div className="flex items-center gap-2 text-slate-400">
        <svg
          width="14"
          height="16"
          viewBox="0 0 14 16"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="shrink-0 text-slate-400"
          aria-hidden="true"
        >
          <path
            d="M4 6V4.5C4 2.84315 5.34315 1.5 7 1.5C8.65685 1.5 10 2.84315 10 4.5V6M3.2 6H10.8C11.6837 6 12.4 6.71634 12.4 7.6V13C12.4 13.8837 11.6837 14.6 10.8 14.6H3.2C2.31634 14.6 1.6 13.8837 1.6 13V7.6C1.6 6.71634 2.31634 6 3.2 6Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
          <circle cx="7" cy="10.3" r="1.1" fill="currentColor" />
        </svg>
        <span className="text-[11px] font-medium text-slate-400 tracking-tight">Conexión Cifrada</span>
      </div>
    </header>
  );
};
