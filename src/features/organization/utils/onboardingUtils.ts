/**
 * Construye la URL absoluta de auto-activación de cuenta combinando el origen actual del navegador
 * con la ruta relativa emitida por el backend (ej. `/registro/<token>`).
 */
export function buildOnboardingUrl(onboardingPath: string): string {
  if (typeof window === 'undefined') {
    return onboardingPath;
  }
  return `${window.location.origin}${onboardingPath}`;
}

/**
 * Formatea la fecha/hora de expiración de una invitación de onboarding al formato local `es-PE`.
 */
export function formatInvitationExpiry(isoOrLocalDate: string): string {
  const parsed = new Date(isoOrLocalDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrLocalDate;
  }
  return parsed.toLocaleString('es-PE', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
