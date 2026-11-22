import React, { useState } from 'react';
import type { IssueChallengeRequest } from '../types/iam.types';

interface LoginCredentialsCardProps {
  onSubmit: (credentials: IssueChallengeRequest) => Promise<void> | void;
  isSubmitting?: boolean;
  isChallengeIssued?: boolean;
  errorMessage?: string | null;
}

/**
 * Paso 1: Formulario Base de Credenciales Institucionales.
 */
export const LoginCredentialsCard: React.FC<LoginCredentialsCardProps> = ({
  onSubmit,
  isSubmitting = false,
  isChallengeIssued = false,
  errorMessage = null,
}) => {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [imageError, setImageError] = useState(false);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setValidationError(null);

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setValidationError('Por favor ingrese su usuario institucional y contraseña.');
      return;
    }

    await onSubmit({
      username: trimmedUser,
      password,
    });
  };

  return (
    <div className="w-full max-w-[364px] flex flex-col">
      {/* Encabezado Superior de Columna Paso 1 */}
      <div className="flex items-center justify-between mb-2.5 px-0.5">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded-full bg-slate-200 text-slate-700 text-[10px] font-bold flex items-center justify-center shrink-0">
            1
          </span>
          <div className="text-[10px] leading-[1.25] font-bold uppercase tracking-wider text-slate-500">
            <div>PASO 1: FORMULARIO</div>
            <div>BASE</div>
          </div>
        </div>

        <span className="inline-flex items-center px-2.5 py-0.5 rounded-[4px] text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
          {isChallengeIssued ? 'Desafío Emitido' : 'Acceso Inicial'}
        </span>
      </div>

      {/* Tarjeta Principal Paso 1 */}
      <div className="bg-white/95 backdrop-blur-sm rounded-xl border border-slate-200/80 shadow-[0_10px_25px_-5px_rgba(15,23,42,0.06),0_8px_10px_-6px_rgba(15,23,42,0.04)] px-7 pt-7 pb-6 transition-all hover:shadow-[0_14px_30px_-5px_rgba(15,23,42,0.08)]">
        {/* Contenedor del Logo / Imagen Institucional */}
        <div className="w-[52px] h-[52px] rounded-xl bg-slate-100 border border-slate-200/70 overflow-hidden flex items-center justify-center mx-auto mb-3.5 select-none shadow-xs">
          {!imageError ? (
            <img
              src="/logo.png"
              alt="Logo Institucional"
              onError={() => setImageError(true)}
              className="w-full h-full object-contain p-1.5"
            />
          ) : (
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#64748b"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect width="18" height="18" x="3" y="3" rx="2" ry="2" />
              <circle cx="9" cy="9" r="2" />
              <path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21" />
            </svg>
          )}
        </div>

        {/* Título Institucional */}
        <h2 className="text-[16px] leading-[1.3] font-bold text-slate-800 text-center mb-5 tracking-[-0.01em]">
          Sistema de Gestión
          <br />
          Documental
        </h2>

        <form onSubmit={handleSubmit} noValidate>
          {/* Campo USUARIO */}
          <div className="mb-4">
            <label
              htmlFor="iam-username"
              className="block text-[9.5px] font-bold uppercase tracking-[0.04em] text-slate-600 mb-1.5"
            >
              USUARIO
            </label>
            <div className="h-[40px] rounded-lg border border-slate-300 bg-slate-50/50 px-3 flex items-center gap-2.5 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/15 transition-all">
              {/* Ícono identificador */}
              <span
                className="inline-flex items-center justify-center w-[16px] h-[13px] rounded-[3px] border border-slate-400 text-[6.5px] font-bold text-slate-600 shrink-0 select-none tracking-tighter"
                aria-hidden="true"
              >
                AB
              </span>
              <input
                id="iam-username"
                name="username"
                type="text"
                autoComplete="username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="eramos@gobierno.gob.pe"
                className="w-full text-[12px] text-slate-800 placeholder-slate-400 bg-transparent outline-none"
              />
            </div>
          </div>

          {/* Campo CONTRASEÑA */}
          <div className="mb-5">
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="iam-password"
                className="text-[9.5px] font-bold uppercase tracking-[0.04em] text-slate-600"
              >
                CONTRASEÑA
              </label>
              <a
                href="#recuperar-acceso"
                onClick={(e) => e.preventDefault()}
                className="text-[10.5px] font-medium text-blue-600 hover:text-blue-700 hover:underline"
              >
                ¿Olvidó su contraseña?
              </a>
            </div>

            <div className="h-[40px] rounded-lg border border-slate-300 bg-slate-50/50 px-3 flex items-center gap-2.5 focus-within:border-blue-600 focus-within:bg-white focus-within:ring-2 focus-within:ring-blue-500/15 transition-all">
              {/* Ícono Candado */}
              <svg
                width="14"
                height="15"
                viewBox="0 0 14 16"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                className="text-slate-400 shrink-0"
                aria-hidden="true"
              >
                <path
                  d="M4 6V4.5C4 2.84315 5.34315 1.5 7 1.5C8.65685 1.5 10 2.84315 10 4.5V6M3.2 6H10.8C11.6837 6 12.4 6.71634 12.4 7.6V13C12.4 13.8837 11.6837 14.6 10.8 14.6H3.2C2.31634 14.6 1.6 13.8837 1.6 13V7.6C1.6 6.71634 2.31634 6 3.2 6Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                  strokeLinecap="round"
                />
              </svg>

              <input
                id="iam-password"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full text-[12px] tracking-[0.12em] text-slate-800 placeholder-slate-400 bg-transparent outline-none"
              />

              {/* Botón Mostrar / Ocultar contraseña */}
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-slate-400 hover:text-slate-600 transition-colors shrink-0 cursor-pointer p-1"
                aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
              >
                <svg
                  width="14"
                  height="14"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
                  <circle cx="12" cy="12" r="3" />
                </svg>
              </button>
            </div>
          </div>

          {(validationError || errorMessage) && (
            <div
              role="alert"
              className="mb-3 rounded-md bg-rose-50 border border-rose-200 px-3 py-2 text-[11px] text-rose-700 font-medium"
            >
              {validationError || errorMessage}
            </div>
          )}

          {/* Botón Primario: Ingresar al Sistema -> */}
          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-[40px] rounded-lg bg-blue-600 hover:bg-blue-700 active:bg-blue-800 disabled:opacity-65 disabled:cursor-not-allowed text-white text-[12px] font-semibold flex items-center justify-center gap-2 shadow-[0_2px_8px_rgba(37,99,235,0.25)] transition-all cursor-pointer"
          >
            <span>{isSubmitting ? 'Validando Credenciales...' : 'Ingresar al Sistema'}</span>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </button>
        </form>

        {/* Enlace Soporte */}
        <div className="border-t border-slate-100 mt-5 pt-3.5 flex items-center justify-center gap-2">
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#94a3b8"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
            <path d="M12 17h.01" />
          </svg>
          <a
            href="#mesa-de-ayuda"
            onClick={(e) => e.preventDefault()}
            className="text-[11px] text-slate-500 hover:text-slate-800 transition-colors"
          >
            Mesa de Ayuda y Soporte Institucional
          </a>
        </div>
      </div>
    </div>
  );
};
