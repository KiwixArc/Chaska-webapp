import { QueryClientProvider } from '@tanstack/react-query';
import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { queryClient } from './core/api/queryClient';
import { AuthProvider } from './core/auth/AuthProvider';
import { KillAgentProvider } from './core/hardware/KillAgentProvider';
import { DashboardPage } from './features/iam/pages/DashboardPage';
import { LoginPage } from './features/iam/pages/LoginPage';
import { CreateWorkerPage } from './features/organization/pages/CreateWorkerPage';
import { DepartmentViewPage } from './features/organization/pages/DepartmentViewPage';
import { DocumentSeriesDetailPage } from './features/organization/pages/DocumentSeriesDetailPage';
import { ExpedientDetailPage } from './features/organization/pages/ExpedientDetailPage';
import { OnboardingCompletionPage } from './features/organization/pages/OnboardingCompletionPage';
import { PersonnelManagementPage } from './features/organization/pages/PersonnelManagementPage';
import { ProtectedRoute } from './shared/components/guards/ProtectedRoute';
import { AppShell } from './shared/components/layout/AppShell';

/**
 * Componente raíz de enrutamiento y composición de proveedores globales Zero Trust.
 *
 * Jerarquía de contexto:
 * `QueryClientProvider` -> `KillAgentProvider` -> `AuthProvider` -> `BrowserRouter` -> `ProtectedRoute` + `AppShell`.
 *
 * Rutas públicas: `/login` y `/registro/:token`.
 * Rutas protegidas (requieren sesión JWT en memoria y hardware anchor): `/dashboard`,
 * `/departamentos`, `/departamentos/:departmentId`, `/series/:seriesId`,
 * `/expedientes/:expedientId`, `/personal` y `/personal/nuevo`.
 */
export const App: React.FC = () => {
  return (
    <QueryClientProvider client={queryClient}>
      <KillAgentProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route path="/login" element={<LoginPage />} />
              <Route path="/registro/:token" element={<OnboardingCompletionPage />} />
              <Route
                element={
                  <ProtectedRoute>
                    <AppShell />
                  </ProtectedRoute>
                }
              >
                <Route path="/dashboard" element={<DashboardPage />} />
                <Route path="/departamentos" element={<DepartmentViewPage />} />
                <Route
                  path="/departamentos/:departmentId"
                  element={<DepartmentViewPage />}
                />
                <Route
                  path="/series/:seriesId"
                  element={<DocumentSeriesDetailPage />}
                />
                <Route
                  path="/expedientes/:expedientId"
                  element={<ExpedientDetailPage />}
                />
                <Route path="/personal" element={<PersonnelManagementPage />} />
                <Route path="/personal/nuevo" element={<CreateWorkerPage />} />
              </Route>
              <Route path="*" element={<Navigate to="/login" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </KillAgentProvider>
    </QueryClientProvider>
  );
};

export default App;
