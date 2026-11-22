import type { AuthenticatedSessionResource } from '../../features/iam/types/iam.types';

/**
 * Almacenamiento en memoria de Cero Confianza (Zero Trust In-Memory Token Store).
 * Siguiendo IAM_FRONTEND_GUIDELINES.md (Sección 7):
 * Evita persistir el accessToken en localStorage para mitigar ataques XSS.
 */

type SessionExpiredListener = (reason: string) => void;
type StepUpPinHandler = () => Promise<boolean>;

const DEFAULT_STEP_UP_TTL_MS = 5 * 60 * 1000;

class ZeroTrustTokenStore {
  private session: AuthenticatedSessionResource | null = null;
  private expiredListeners = new Set<SessionExpiredListener>();
  private stepUpPinHandler: StepUpPinHandler | null = null;
  private inFlightStepUpPromise: Promise<boolean> | null = null;
  private stepUpVerifiedUntil = 0;

  public getSession(): AuthenticatedSessionResource | null {
    return this.session;
  }

  public getAccessToken(): string | null {
    return this.session?.accessToken ?? null;
  }

  public setSession(session: AuthenticatedSessionResource | null): void {
    this.session = session;
    this.stepUpVerifiedUntil = 0;
  }

  public clearSession(reason?: string): void {
    const hadSession = this.session !== null;
    this.session = null;
    this.stepUpVerifiedUntil = 0;
    this.inFlightStepUpPromise = null;
    if (hadSession && reason) {
      this.expiredListeners.forEach((listener) => listener(reason));
    }
  }

  public markStepUpVerified(ttlMs = DEFAULT_STEP_UP_TTL_MS): void {
    this.stepUpVerifiedUntil = Date.now() + ttlMs;
  }

  public clearStepUpVerification(): void {
    this.stepUpVerifiedUntil = 0;
  }

  public isStepUpRecentlyVerified(): boolean {
    return this.stepUpVerifiedUntil > Date.now();
  }

  public onSessionInvalidated(listener: SessionExpiredListener): () => void {
    this.expiredListeners.add(listener);
    return () => {
      this.expiredListeners.delete(listener);
    };
  }

  public registerStepUpPinHandler(handler: StepUpPinHandler | null): void {
    this.stepUpPinHandler = handler;
  }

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

