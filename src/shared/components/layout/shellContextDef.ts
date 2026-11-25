import { createContext, useContext } from 'react';

/**
 * Contrato de estado compartido del shell autenticado ({@link ShellProvider}).
 */
export interface ShellContextValue {
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  searchPlaceholder: string;
  setSearchPlaceholder: (value: string) => void;
  isMobileSidebarOpen: boolean;
  setMobileSidebarOpen: (open: boolean) => void;
  toggleMobileSidebar: () => void;
}

/** Instancia de contexto React para el shell de navegación y búsqueda global. */
export const ShellContext = createContext<ShellContextValue | undefined>(undefined);

/**
 * Hook de acceso al estado del shell (`searchQuery`, `isMobileSidebarOpen`, etc.).
 * Debe invocarse dentro de `<ShellProvider>`.
 */
export function useShell(): ShellContextValue {
  const ctx = useContext(ShellContext);
  if (!ctx) {
    throw new Error('useShell debe utilizarse dentro de <ShellProvider>');
  }
  return ctx;
}
