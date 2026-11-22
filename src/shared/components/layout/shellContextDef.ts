import { createContext, useContext } from 'react';

export interface ShellContextValue {
  searchQuery: string;
  setSearchQuery: (value: string) => void;
  searchPlaceholder: string;
  setSearchPlaceholder: (value: string) => void;
  isMobileSidebarOpen: boolean;
  setMobileSidebarOpen: (open: boolean) => void;
  toggleMobileSidebar: () => void;
}

export const ShellContext = createContext<ShellContextValue | undefined>(undefined);

export function useShell(): ShellContextValue {
  const ctx = useContext(ShellContext);
  if (!ctx) {
    throw new Error('useShell debe utilizarse dentro de <ShellProvider>');
  }
  return ctx;
}
