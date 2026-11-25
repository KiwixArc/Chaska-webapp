import { FileCheck2, KeyRound, LogOut, Menu, Search, ShieldCheck, X } from 'lucide-react';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../../core/auth/AuthProvider';
import { AuthorizationPolicyModal } from '../../../core/auth/AuthorizationPolicyModal';
import { CONFIDENTIALITY_META } from '../../../core/auth/policyCatalog';
import { useAuthorizationPolicy } from '../../../core/auth/useAuthorizationPolicy';
import { useKillAgent } from '../../../core/hardware/KillAgentProvider';
import { useCurrentUserProfile } from '../../../features/organization/hooks/useOrganizationQueries';
import { getPrimaryRoleLabel, getUserInitials } from '../../utils/userDisplay';
import { useShell } from './shellContextDef';

/**
 * Barra superior fija (`sticky top-0`) del espacio autenticado {@link AppShell}.
 *
 * Integra el botón de drawer móvil, buscador global sincronizado con `ShellProvider`,
 * indicador en vivo de estado del DNIe 3.0 (`useKillAgent`), badge de nivel ABAC máximo
 * con acceso a {@link AuthorizationPolicyModal}, perfil del trabajador y cierre de sesión seguro.
 */
export const AppToolbar: React.FC = () => {
  const { session, logout } = useAuth();
  const policy = useAuthorizationPolicy();
  const { isConnected, hardwareStatus } = useKillAgent();
  const { data: currentUser } = useCurrentUserProfile();
  const {
    searchQuery,
    setSearchQuery,
    searchPlaceholder,
    toggleMobileSidebar,
  } = useShell();

  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [isPolicyModalOpen, setIsPolicyModalOpen] = useState(false);

  if (!session) return null;

  const displayName = currentUser?.fullName || session.fullName;
  const displayEmail = currentUser?.email || session.email;
  const displayBadge =
    policy.businessProfileName ||
    currentUser?.businessProfileName ||
    session.businessProfileName ||
    getPrimaryRoleLabel(session.activeRoles);
  const initials = getUserInitials(
    displayName,
    currentUser?.firstNames,
    currentUser?.lastNames
  );
  const abacMeta = CONFIDENTIALITY_META[policy.maxConfidentialityLevel];
  const activeReaderName =
    hardwareStatus.readerName || session.readerName || null;

  const hardwarePill =
    isConnected && hardwareStatus.cardPresent
      ? {
          container: 'bg-emerald-50 border-emerald-200 text-emerald-700',
          dot: 'bg-emerald-500',
          label: 'DNIe Conectado',
        }
      : isConnected
        ? {
            container: 'bg-amber-50 border-amber-200 text-amber-800',
            dot: 'bg-amber-500',
            label: 'Sin DNIe',
          }
        : {
            container: 'bg-rose-50 border-rose-200 text-rose-700',
            dot: 'bg-rose-500',
            label: 'Lector Desconectado',
          };

  const handleLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logout();
    } finally {
      setIsLoggingOut(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200/90 px-3 sm:px-5 lg:px-6 flex items-center justify-between gap-3">
        {/* Izquierda: Menú móvil + Marca institucional */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={toggleMobileSidebar}
            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer"
            aria-label="Abrir menú de navegación"
          >
            <Menu className="w-5 h-5" />
          </button>

          <Link
            to="/dashboard"
            className="flex items-center gap-2.5 group focus:outline-none"
          >
            <span className="w-8 h-8 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-xs group-hover:bg-blue-700 transition-colors shrink-0">
              <FileCheck2 className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="text-[14px] sm:text-[15px] font-bold text-slate-900 tracking-tight whitespace-nowrap hidden sm:inline">
              Sistema de Gestión Documental
            </span>
          </Link>
        </div>

        {/* Centro: Buscador global */}
        <div className="flex-1 max-w-[420px] mx-2">
          <div className="relative flex items-center">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label="Buscar expediente o documento"
              className="w-full h-9 pl-9 pr-8 rounded-lg bg-slate-100/90 hover:bg-slate-100 focus:bg-white border border-slate-200/80 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 text-[13px] text-slate-800 placeholder:text-slate-400 outline-none transition-all"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpiar búsqueda"
                className="absolute right-2.5 p-0.5 rounded text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Derecha: Permisos del Cargo + Estado de hardware + Perfil dinámico + Logout */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {/* Botón / Pill interactivo de Permisos del Cargo */}
          <button
            type="button"
            onClick={() => setIsPolicyModalOpen(true)}
            title="Ver permisos y nivel de acceso de mi cargo"
            className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-bold transition-all hover:shadow-2xs cursor-pointer ${abacMeta.badgeClass}`}
          >
            <ShieldCheck className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Permisos de mi Cargo · Nivel: {abacMeta.label}</span>
            {policy.requiresPinStepUp && (
              <KeyRound
                className="w-3 h-3 shrink-0 opacity-80"
                aria-label="Requiere PIN"
              />
            )}
          </button>

          {/* Pill en tiempo real de estado de hardware */}
          <div
            className={`hidden md:inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-[11.5px] font-semibold select-none ${hardwarePill.container}`}
            title={[
              activeReaderName ? `Lectora: ${activeReaderName}` : 'Estado del lector de DNIe',
              session.clientIpAddress ? `IP de sesión: ${session.clientIpAddress}` : null,
            ]
              .filter(Boolean)
              .join(' • ')}
          >
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${hardwarePill.dot}`}
              aria-hidden="true"
            />
            <span className="whitespace-nowrap">{hardwarePill.label}</span>
            {activeReaderName && (
              <span className="hidden 2xl:inline text-[10.5px] opacity-80 font-normal truncate max-w-[150px] border-l border-current/25 pl-1.5">
                {activeReaderName}
              </span>
            )}
          </div>

          <div className="h-6 w-px bg-slate-200 hidden md:block" aria-hidden="true" />

          {/* Bloque de perfil del usuario autenticado */}
          <div className="flex items-center gap-2.5">
            <div
              className="w-9 h-9 rounded-full bg-blue-600/10 border border-blue-200 text-blue-700 font-bold text-[12px] flex items-center justify-center shrink-0 select-none"
              aria-hidden="true"
            >
              {initials}
            </div>

            <div className="hidden sm:flex flex-col min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-[12.5px] font-semibold text-slate-900 truncate max-w-[135px] lg:max-w-[165px]">
                  {displayName}
                </span>
                <button
                  type="button"
                  onClick={() => setIsPolicyModalOpen(true)}
                  title={`${displayBadge} — Clic para ver permisos de mi cargo`}
                  className="inline-flex items-center px-1.5 py-0.5 rounded bg-blue-50 hover:bg-blue-100 border border-blue-200/80 text-blue-700 text-[9.5px] font-bold uppercase tracking-wide truncate max-w-[155px] transition-colors cursor-pointer"
                >
                  {displayBadge}
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-500 truncate max-w-[175px]">
                  {displayEmail}
                </span>
                <span className="text-[10px] font-semibold text-slate-400 xl:hidden">
                  · Nivel: {abacMeta.label}
                </span>
              </div>
            </div>
          </div>

          {/* Botón de cierre de sesión */}
          <button
            type="button"
            onClick={() => void handleLogout()}
            disabled={isLoggingOut}
            title="Cerrar sesión"
            aria-label="Cerrar sesión"
            className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 active:bg-rose-100 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </header>

      <AuthorizationPolicyModal
        isOpen={isPolicyModalOpen}
        onClose={() => setIsPolicyModalOpen(false)}
      />
    </>
  );
};
