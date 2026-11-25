import type { AuthenticatedSessionResource } from '../../features/iam/types/iam.types';

/**
 * Almacenamiento en memoria de Cero Confianza (Zero Trust In-Memory Token Store).
 * Siguiendo IAM_FRONTEND_GUIDELINES.md (Sección 7):
 * Evita persistir el accessToken en localStorage para mitigar ataques XSS.
 */

type SessionExpiredListener = (reason: string) => void;
type StepUpPinHandler = () => Promise<boolean>;

const DEFAULT_STEP_UP_TTL_MS = 5 * 60 * 1000;

/**
 * Almacén singleton en memoria para la sesión Zero Trust (`AuthenticatedSessionResource`).
 *
 * Mantiene el JWT únicamente en RAM (nunca en `localStorage`/`sessionStorage`) para mitigar XSS,
 * coordina listeners de invalidación por HTTP 401 y gestiona la ventana temporal de verificación
 * Step-Up PIN ante respuestas HTTP 428 (`X-Step-Up-Pin-Verified`).
 */
class ZeroTrustTokenStore {
  private session: AuthenticatedSessionResource | null = null;
  private expiredListeners = new Set<SessionExpiredListener>();
  private stepUpPinHandler: StepUpPinHandler | null = null;
  private inFlightStepUpPromise: Promise<boolean> | null = null;
  private stepUpVerifiedUntil = 0;

  /** Retorna la sesión autenticada actual en memoria o `null` si no existe. */
  public getSession(): AuthenticatedSessionResource | null {
    return this.session;
  }

  /** Retorna el JWT Bearer activo en memoria o `null`. */
  public getAccessToken(): string | null {
    return this.session?.accessToken ?? null;
  }

  /** Almacena una nueva sesión autenticada y reinicia la caché de verificación Step-Up PIN. */
  public setSession(session: AuthenticatedSessionResource | null): void {
    this.session = session;
    this.stepUpVerifiedUntil = 0;
  }

  /**
   * Limpia inmediatamente la sesión y el JWT en memoria.
   * Si existía una sesión previa y se provee `reason`, notifica a los suscriptores (ej. `AuthProvider`).
   */
  public clearSession(reason?: string): void {
    const hadSession = this.session !== null;
    this.session = null;
    this.stepUpVerifiedUntil = 0;
    this.inFlightStepUpPromise = null;
    if (hadSession && reason) {
      this.expiredListeners.forEach((listener) => listener(reason));
    }
  }

  /** Registra una verificación Step-Up PIN exitosa válida durante `ttlMs` (por defecto 5 min). */
  public markStepUpVerified(ttlMs = DEFAULT_STEP_UP_TTL_MS): void {
    this.stepUpVerifiedUntil = Date.now() + ttlMs;
  }

  /** Invalida manualmente la marca temporal de Step-Up PIN. */
  public clearStepUpVerification(): void {
    this.stepUpVerifiedUntil = 0;
  }

  /** Indica si el usuario superó recientemente una validación Step-Up PIN vigente. */
  public isStepUpRecentlyVerified(): boolean {
    return this.stepUpVerifiedUntil > Date.now();
  }

  /** Suscribe un callback ante invalidación forzada de sesión (HTTP 401); devuelve función de limpieza. */
  public onSessionInvalidated(listener: SessionExpiredListener): () => void {
    this.expiredListeners.add(listener);
    return () => {
      this.expiredListeners.delete(listener);
    };
  }

  /** Registra el manejador encargado de solicitar el Step-Up PIN mediante `KILLAgent` ante HTTP 428. */
  public registerStepUpPinHandler(handler: StepUpPinHandler | null): void {
    this.stepUpPinHandler = handler;
  }

  /**
   * Solicita verificación Step-Up PIN de forma deduplicada para peticiones HTTP 428 concurrentes.
   * Reutiliza la misma promesa en vuelo y marca `stepUpVerifiedUntil` si el usuario aprueba con su DNIe.
   */
  public async requestStepUpPinVerification(): Promise<boolean> {
    if (!this.stepUpPinHandler) {
      return false;
    }
    if (this.isStepUpRecentlyVerified()) {
      return true;
    }
    if (this.inFlightStepUpPromise) {
      return this.inFlightStepUpPromise;
    }

    const promise = (async () => {
      try {
        const verified = await this.stepUpPinHandler!();
        if (verified) {
          this.markStepUpVerified();
        }
        return verified;
      } finally {
        this.inFlightStepUpPromise = null;
      }
    })();

    this.inFlightStepUpPromise = promise;
    return promise;
  }
}

export const tokenStore = new ZeroTrustTokenStore();

