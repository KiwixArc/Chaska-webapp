import React, { useCallback, useMemo, useState } from 'react';
import { ShellContext, type ShellContextValue } from './shellContextDef';

export const ShellProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchPlaceholder, setSearchPlaceholder] = useState('Buscar expediente o documento...');
  const [isMobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const toggleMobileSidebar = useCallback(() => {
    setMobileSidebarOpen((prev) => !prev);
  }, []);

  const value = useMemo<ShellContextValue>(
    () => ({
      searchQuery,
      setSearchQuery,
      searchPlaceholder,
      setSearchPlaceholder,
      isMobileSidebarOpen,
      setMobileSidebarOpen,
      toggleMobileSidebar,
    }),
    [searchQuery, searchPlaceholder, isMobileSidebarOpen, toggleMobileSidebar]
  );

  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
};
