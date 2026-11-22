import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../../core/auth/AuthProvider';
import type { RoleType, SystemPermission } from '../../../features/iam/types/iam.types';

interface ProtectedRouteProps {
  children: React.ReactNode;
  requiredRoles?: RoleType[];
  requiredPermissions?: SystemPermission[];
}

/**
 * Guardián de rutas Zero Trust.
 * Valida sesión autenticada en memoria, Macro Roles (RoleType) y Permisos Atómicos (SystemPermission).
 */
export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  children,
  requiredRoles,
  requiredPermissions,
}) => {
  const { isAuthenticated, hasRole, hasPermission } = useAuth();
  const location = useLocation();

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (requiredRoles && requiredRoles.length > 0) {
    const hasMatchingRole = requiredRoles.some((role) => hasRole(role));
    if (!hasMatchingRole) {
      return <Navigate to="/unauthorized" replace />;
    }
  }

  if (requiredPermissions && requiredPermissions.length > 0) {
    const hasAllPermissions = requiredPermissions.every((perm) => hasPermission(perm));
    if (!hasAllPermissions) {
      return <Navigate to="/unauthorized" replace />;
    }
  }

  return <>{children}</>;
};

