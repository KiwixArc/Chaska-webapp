import React from 'react';
import { Outlet } from 'react-router-dom';
import { AppSidebar } from './AppSidebar';
import { AppToolbar } from './AppToolbar';
import { ShellProvider } from './ShellProvider';

interface AppShellProps {
  children?: React.ReactNode;
}

/**
 * Contenedor maestro autenticado: AppToolbar fijo arriba, AppSidebar dinámico a la izquierda y área principal #F6F8FB.
 */
export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  return (
    <ShellProvider>
      <div className="min-h-screen h-screen flex flex-col bg-[#F6F8FB] text-slate-900 overflow-hidden">
        <AppToolbar />
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <AppSidebar />
          <main className="flex-1 min-w-0 overflow-y-auto bg-[#F6F8FB]">
            <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
              {children ?? <Outlet />}
            </div>
          </main>
        </div>
      </div>
    </ShellProvider>
  );
};
