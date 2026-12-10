import { ENV } from '../../config/env';
import type {
  AuthChallengePayload,
  DocumentDigestPayload,
  HardwareStatus,
  KillAgentError,
  KillAgentEventCallbacks,
  SignAuthChallengeOptions,
  SignDocumentDigestParams,
  SigningCertificateResponse,
} from './killAgent.types';

interface KillAgentInboundMessage {
  type:
    | 'CONNECTION_ESTABLISHED'
    | 'CARD_REMOVED'
    | 'CARD_INSERTED'
    | 'READER_STATUS_CHANGED'
    | 'SIGNING_CERTIFICATE_RESPONSE'
    | 'ERROR'
    | (string & {});
  requestId?: string;
  wsConnectionId?: string;
  version?: string;
  hardwareStatus?: HardwareStatus;
  timestamp?: string;
  readerPresent?: boolean;
  readerName?: string | null;
  status?: string;
  certificatePem?: string | null;
  certificateDni?: string | null;
  certificateSerialNumber?: string | null;
  payload?: unknown;
  errorCode?: KillAgentError['errorCode'];
  message?: string;
  attemptsRemaining?: number | null;
}

interface PendingRequest {
  operationType: string;
  resolve: (value: KillAgentInboundMessage) => void;
  reject: (reason: unknown) => void;
  cleanup: () => void;
}

const PREFERRED_ENDPOINT_STORAGE_KEY = 'chaska.killagent.preferredEndpoint';
const LOOPBACK_WS_REGEX = /^(ws|wss):\/\/(127\.0\.0\.1|localhost)(:\d+)?(\/?)$/i;

function normalizeLoopbackUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function resolveLoopbackAlternateEndpoint(endpoint: string): string | null {
  const normalized = normalizeLoopbackUrl(endpoint);
  const match = LOOPBACK_WS_REGEX.exec(normalized);
  if (!match) {
    return null;
  }
  const currentScheme = match[1].toLowerCase();
  const host = match[2];
  const port = match[3] ?? '';
  const alternateScheme = currentScheme === 'wss' ? 'ws' : 'wss';
  return `${alternateScheme}://${host}${port}`;
}

function readCachedPreferredEndpoint(allowed: string[]): string | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const raw = window.localStorage.getItem(PREFERRED_ENDPOINT_STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const normalized = normalizeLoopbackUrl(raw);
    return allowed.includes(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

function persistPreferredEndpoint(endpoint: string): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    window.localStorage.setItem(
      PREFERRED_ENDPOINT_STORAGE_KEY,
      normalizeLoopbackUrl(endpoint)
    );
  } catch {
    // Ignorar errores de almacenamiento en navegadores restringidos
  }
}

const DEFAULT_HARDWARE_STATUS: HardwareStatus = {
  readerPresent: false,
  cardPresent: false,
  readerName: null,
  cardType: 'NONE',
  isMock: false,
};

function createAbortError(): DOMException {
  return new DOMException('Operación cancelada en KILLAgent.', 'AbortError');
}

/**
 * Type guard que identifica errores estructurados emitidos por `KILLAgent`
 * (por ejemplo `PIN_INCORRECT`, `PIN_LOCKED`, `CARD_NOT_PRESENT`).
 */
export function isKillAgentError(err: unknown): err is KillAgentError {
  return Boolean(err && typeof err === 'object' && 'errorCode' in err);
}

/**
 * Determina si una excepción corresponde a una cancelación explícita (`AbortError`)
 * originada por el usuario, timeout o extracción física del DNIe durante una firma.
 */
export function isAbortError(err: unknown): boolean {
  return Boolean(
    err &&
      typeof err === 'object' &&
      'name' in err &&
      (err as { name?: string }).name === 'AbortError'
  );
}

/**
 * Cliente WebSocket de Producción para KILLAgent (127.0.0.1:3000)
 * Implementa el protocolo Zero Trust Hardware Anchor & PKCS#11 DNIe 3.0
 */
export class KillAgentClient {
  private ws: WebSocket | null = null;
  private pendingRequests = new Map<string, PendingRequest>();
  private listeners: KillAgentEventCallbacks = {};
  private currentHardwareStatus: HardwareStatus = { ...DEFAULT_HARDWARE_STATUS };
  private wsConnectionId: string | null = null;
  private isExplicitlyClosed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private inFlightConnectPromise: Promise<HardwareStatus> | null = null;
  private abortInFlightConnect: (() => void) | null = null;
  private readonly endpoint: string;

  constructor(endpoint: string = ENV.KILL_AGENT_WS_URL) {
    this.endpoint = endpoint;
  }

  /**
   * Registra callbacks reactivos para handshake, desconexión y eventos push de lectora/tarjeta.
   */
  public setListeners(listeners: KillAgentEventCallbacks): void {
    this.listeners = { ...this.listeners, ...listeners };
  }

  /** Retorna la última instantánea conocida del lector SmartCard y la presencia del DNIe. */
  public getHardwareStatus(): HardwareStatus {
    return this.currentHardwareStatus;
  }

  /** Retorna el identificador de sesión WebSocket asignado por `KILLAgent` (`CONNECTION_ESTABLISHED`). */
  public getConnectionId(): string | null {
    return this.wsConnectionId;
  }

  /** Indica si el socket loopback está abierto y completó el handshake inicial con `wsConnectionId`. */
  public isConnected(): boolean {
    return (
      this.ws !== null &&
      this.ws.readyState === WebSocket.OPEN &&
      this.wsConnectionId !== null
    );
  }

  /**
   * Abre la conexión WebSocket contra `KILLAgent` con descubrimiento bidireccional (`ws://` <-> `wss://`)
   * en loopback y caché del esquema exitoso en `localStorage` para evitar intentos fallidos repetidos.
   */
  public connect(): Promise<HardwareStatus> {
    this.isExplicitlyClosed = false;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    if (this.inFlightConnectPromise) {
      return this.inFlightConnectPromise;
    }

    if (this.isConnected()) {
      return Promise.resolve(this.currentHardwareStatus);
    }

    const primary = normalizeLoopbackUrl(this.endpoint);
    const alternate = resolveLoopbackAlternateEndpoint(primary);
    const allowedCandidates = alternate ? [primary, alternate] : [primary];
    const cachedPreferred = alternate
      ? readCachedPreferredEndpoint(allowedCandidates)
      : null;

    const candidates =
      alternate && cachedPreferred === alternate
        ? [alternate, primary]
        : allowedCandidates;

    const attemptAndCache = (target: string): Promise<HardwareStatus> =>
      this.openSocketAttempt(target).then((status) => {
        persistPreferredEndpoint(target);
        return status;
      });

    const connectFlow = attemptAndCache(candidates[0])
      .catch(async (primaryErr: unknown) => {
        if (this.isExplicitlyClosed || candidates.length < 2) {
          throw primaryErr;
        }
        if (
          primaryErr instanceof Error &&
          primaryErr.message.includes('ALLOWED_ORIGINS')
        ) {
          throw primaryErr;
        }
        return attemptAndCache(candidates[1]);
      })
      .catch((finalErr: unknown) => {
        if (!this.isExplicitlyClosed) {
          this.scheduleReconnect();
        }
        throw finalErr;
      });

    this.inFlightConnectPromise = connectFlow.finally(() => {
      this.inFlightConnectPromise = null;
      this.abortInFlightConnect = null;
    });
    return this.inFlightConnectPromise;
  }

  private openSocketAttempt(targetEndpoint: string): Promise<HardwareStatus> {
    let ws: WebSocket;
    try {
      ws = new WebSocket(targetEndpoint);
    } catch (err) {
      return Promise.reject(err);
    }

    this.ws = ws;

    return new Promise<HardwareStatus>((resolve, reject) => {
      let settled = false;

      const settleResolve = (status: HardwareStatus) => {
        if (settled) return;
        settled = true;
        clearTimeout(connectionTimeout);
        this.abortInFlightConnect = null;
        resolve(status);
      };

      const settleReject = (err: Error) => {
        if (settled) return;
        settled = true;
        clearTimeout(connectionTimeout);
        this.abortInFlightConnect = null;
        reject(err);
      };

      this.abortInFlightConnect = () => {
        settleReject(new Error('Conexión con el agente local KILLAgent cancelada.'));
      };

      const connectionTimeout = setTimeout(() => {
        if (!settled) {
          settleReject(
            new Error(
              'Timeout al conectar con KILLAgent en 127.0.0.1:3000. Verifique que el daemon local esté en ejecución.'
            )
          );
          if (ws.readyState === WebSocket.CONNECTING || ws.readyState === WebSocket.OPEN) {
            ws.close();
          }
        }
      }, 3000);

      ws.onopen = () => {
        if (this.ws !== ws) return;
        this.reconnectAttempts = 0;
      };

      ws.onclose = (event) => {
        if (!settled) {
          const originInfo =
            typeof window !== 'undefined' ? window.location.origin : 'desconocido';
          const reasonMsg =
            event.code === 1008
              ? `El origen web (${originInfo}) no está autorizado en ALLOWED_ORIGINS del agente local KILLAgent.`
              : 'La conexión con el agente local KILLAgent se cerró antes de completar el handshake.';
          settleReject(new Error(reasonMsg));
        }
        if (this.ws !== ws) {
          return;
        }
        this.ws = null;
        this.wsConnectionId = null;
        this.currentHardwareStatus = { ...DEFAULT_HARDWARE_STATUS };
        this.rejectAllPending(new Error('Conexión con el agente local KILLAgent cerrada.'));
        this.listeners.onDisconnected?.();

        if (settled && !this.isExplicitlyClosed) {
          this.scheduleReconnect();
        }
      };

      ws.onerror = () => {
        if (!settled) {
          settleReject(
            new Error(
              `No se pudo establecer conexión con el agente local KILLAgent (${targetEndpoint}).`
            )
          );
        }
      };

      ws.onmessage = (event) => {
        if (this.ws !== ws) return;
        try {
          const msg = JSON.parse(String(event.data)) as KillAgentInboundMessage;
          this.handleIncomingMessage(msg, settleResolve);
        } catch (err) {
          console.error('[KILLAgentClient] Error al procesar trama JSON:', err);
        }
      };
    });
  }

  /**
   * Cierra explícitamente la conexión WebSocket, detiene reintentos automáticos
   * y rechaza cualquier solicitud criptográfica pendiente en vuelo.
   */
  public disconnect(): void {
    this.isExplicitlyClosed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.abortInFlightConnect) {
      this.abortInFlightConnect();
      this.abortInFlightConnect = null;
    }
    this.inFlightConnectPromise = null;
    const currentWs = this.ws;
    this.ws = null;
    this.wsConnectionId = null;
    this.currentHardwareStatus = { ...DEFAULT_HARDWARE_STATUS };
    this.rejectAllPending(new Error('Conexión con el agente local KILLAgent cerrada.'));
    if (currentWs) {
      currentWs.close();
    }
  }

  /**
   * Consulta explícita de estado de lectora y tarjeta (GET_HARDWARE_STATUS)
   */
  public async queryHardwareStatus(timeoutMs = 5000): Promise<HardwareStatus> {
    const requestId = `req-status-${crypto.randomUUID()}`;
    const response = await this.sendRequest(
      { type: 'GET_HARDWARE_STATUS', requestId },
      requestId,
      timeoutMs
    );
    if (response?.hardwareStatus) {
      this.currentHardwareStatus = response.hardwareStatus;
      this.listeners.onStatusChange?.(this.currentHardwareStatus);
    }
    return this.currentHardwareStatus;
  }

  /**
   * Consulta no interactiva del certificado de firma `FIR` (`nonRepudiation`, ranura 1) en `KILLAgent` (`GET_SIGNING_CERTIFICATE`).
   * Retorna `SigningCertificateResponse` (con `certificatePem: null` si el middleware PKCS#11 requiere autenticación previa con PIN)
   * o `null` de forma segura si el socket no está conectado o expira el timeout.
   */
  public async getSigningCertificate(
    timeoutMs = 5000
  ): Promise<SigningCertificateResponse | null> {
    if (!this.isConnected()) {
      return null;
    }

    const requestId = `req-cert-${crypto.randomUUID()}`;
    try {
      const response = await this.sendRequest(
        { type: 'GET_SIGNING_CERTIFICATE', requestId },
        requestId,
        timeoutMs
      );

      if (response.type !== 'SIGNING_CERTIFICATE_RESPONSE') {
        return null;
      }

      const nestedPayload =
        response.payload && typeof response.payload === 'object'
          ? (response.payload as Record<string, unknown>)
          : null;

      const rawPem =
        response.certificatePem ??
        (typeof nestedPayload?.certificatePem === 'string'
          ? nestedPayload.certificatePem
          : null);
      const normalizedPem =
        typeof rawPem === 'string' && rawPem.trim().length > 0 ? rawPem.trim() : null;

      const rawDni =
        response.certificateDni ??
        (typeof nestedPayload?.certificateDni === 'string'
          ? nestedPayload.certificateDni
          : null);
      const rawSerial =
        response.certificateSerialNumber ??
        (typeof nestedPayload?.certificateSerialNumber === 'string'
          ? nestedPayload.certificateSerialNumber
          : null);

      return {
        requestId: response.requestId || requestId,
        certificatePem: normalizedPem,
        certificateDni: rawDni,
        certificateSerialNumber: rawSerial,
      };
    } catch {
      return null;
    }
  }

  /**
   * Alias de compatibilidad que retorna la respuesta solo cuando `certificatePem` está presente en caché de `KILLAgent`.
   */
  public async getCachedSigningCertificate(
    timeoutMs = 5000
  ): Promise<SigningCertificateResponse | null> {
    const response = await this.getSigningCertificate(timeoutMs);
    return response?.certificatePem ? response : null;
  }

  /**
   * Operación 1: Validación Criptográfica de Reto de Autenticación (SIGN_AUTH_CHALLENGE)
   * Utilizado en Fase 2 del Login Zero Trust, Revalidación de Sesión Activa y Step-Up (428)
   */
  public async signAuthChallenge(
    nonce: string,
    timeoutOrOptions?: number | SignAuthChallengeOptions
  ): Promise<AuthChallengePayload> {
    const options: SignAuthChallengeOptions =
      typeof timeoutOrOptions === 'number'
        ? { timeoutMs: timeoutOrOptions }
        : (timeoutOrOptions ?? {});
    const timeoutMs = options.timeoutMs ?? 31_500;
    const requestId = `req-auth-${crypto.randomUUID()}`;

    const requestPayload: Record<string, unknown> = {
      type: 'SIGN_AUTH_CHALLENGE',
      requestId,
      nonce,
      ...(options.waitForCard ? { waitForCard: true } : {}),
    };
    if (options.operationTitle) {
      requestPayload.operationTitle = options.operationTitle;
    }
    if (options.operationDescription) {
      requestPayload.operationDescription = options.operationDescription;
    }
    if (options.signingIntent) {
      requestPayload.signingIntent = options.signingIntent;
    }

    const response = await this.sendRequest(
      requestPayload,
      requestId,
      timeoutMs,
      options.signal
    );

    const payload = response.payload as AuthChallengePayload;
    return {
      ...payload,
      wsConnectionId: payload.wsConnectionId || this.wsConnectionId || 'ws-killagent-local',
    };
  }

  /**
   * Operación 2: Firma de Digest SHA-256 de Documento PAdES-LTV (SIGN_DOCUMENT_DIGEST)
   */
  public async signDocumentDigest(
    params: SignDocumentDigestParams,
    timeoutMs = 90_000
  ): Promise<DocumentDigestPayload> {
    const requestId = `req-doc-${crypto.randomUUID()}`;
    const requestPayload: Record<string, unknown> = {
      type: 'SIGN_DOCUMENT_DIGEST',
      requestId,
      slotId: params.slotId,
      documentHash: params.documentHash,
      documentTitle: params.documentTitle,
      signerRole: params.signerRole || 'SIGNER',
    };
    if (params.signingIntent) {
      requestPayload.signingIntent = params.signingIntent;
    }

    const response = await this.sendRequest(
      requestPayload,
      requestId,
      timeoutMs
    );
    return response.payload as DocumentDigestPayload;
  }

  /**
   * Cancela explícitamente la operación interactiva activa en KILLAgent
   */
  public cancelActiveOperation(requestId?: string): void {
    const targetEntry = requestId
      ? this.pendingRequests.get(requestId)
        ? ([requestId, this.pendingRequests.get(requestId)!] as const)
        : null
      : (Array.from(this.pendingRequests.entries()).find(
          ([, req]) =>
            req.operationType === 'SIGN_AUTH_CHALLENGE' ||
            req.operationType === 'SIGN_DOCUMENT_DIGEST'
        ) ?? null);

    const targetRequestId = requestId ?? targetEntry?.[0];
    this.sendCancelOperation(targetRequestId);

    if (targetEntry) {
      const [pendingId, pending] = targetEntry;
      this.pendingRequests.delete(pendingId);
      pending.cleanup();
      pending.reject(createAbortError());
    }
  }

  private sendCancelOperation(requestId?: string): void {
    if (!this.isConnected()) {
      return;
    }
    try {
      this.ws?.send(
        JSON.stringify(
          requestId
            ? { type: 'CANCEL_ACTIVE_OPERATION', requestId }
            : { type: 'CANCEL_ACTIVE_OPERATION' }
        )
      );
    } catch {
      // Ignorar si el socket se cerró justo antes de enviar la cancelación
    }
  }

  private sendRequest(
    payload: Record<string, unknown>,
    requestId: string,
    timeoutMs: number,
    signal?: AbortSignal
  ): Promise<KillAgentInboundMessage> {
    return new Promise((resolve, reject) => {
      if (!this.isConnected()) {
        return reject(new Error('El agente local KILLAgent no está conectado.'));
      }
      if (signal?.aborted) {
        return reject(createAbortError());
      }

      const operationType = String(payload.type ?? '');

      const onAbort = () => {
        const pending = this.pendingRequests.get(requestId);
        if (!pending) return;
        this.pendingRequests.delete(requestId);
        pending.cleanup();
        this.sendCancelOperation(requestId);
        reject(createAbortError());
      };

      const timer = setTimeout(() => {
        const pending = this.pendingRequests.get(requestId);
        if (!pending) return;
        this.pendingRequests.delete(requestId);
        pending.cleanup();
        if (
          operationType === 'SIGN_AUTH_CHALLENGE' ||
          operationType === 'SIGN_DOCUMENT_DIGEST'
        ) {
          this.sendCancelOperation(requestId);
        }
        reject(new Error('Tiempo de espera agotado esperando validación de PIN en KILLAgent.'));
      }, timeoutMs);

      const cleanup = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      };

      signal?.addEventListener('abort', onAbort, { once: true });
      this.pendingRequests.set(requestId, { operationType, resolve, reject, cleanup });

      try {
        this.ws!.send(JSON.stringify(payload));
      } catch (err) {
        this.pendingRequests.delete(requestId);
        cleanup();
        reject(err);
      }
    });
  }

  private handleIncomingMessage(
    msg: KillAgentInboundMessage,
    initialConnectResolve?: (status: HardwareStatus) => void
  ): void {
    // 1. Handshake inicial: CONNECTION_ESTABLISHED
    if (msg.type === 'CONNECTION_ESTABLISHED') {
      this.wsConnectionId = msg.wsConnectionId || 'ws-killagent-session';
      this.currentHardwareStatus = msg.hardwareStatus ?? { ...DEFAULT_HARDWARE_STATUS };
      this.listeners.onConnected?.(this.wsConnectionId, this.currentHardwareStatus);
      this.listeners.onStatusChange?.({ ...this.currentHardwareStatus });
      initialConnectResolve?.(this.currentHardwareStatus);
      return;
    }

    // 2. Evento Push Kill-Switch: CARD_REMOVED (< 10ms)
    if (msg.type === 'CARD_REMOVED') {
      this.currentHardwareStatus = {
        ...this.currentHardwareStatus,
        cardPresent: false,
        cardType: 'NONE',
      };
      this.listeners.onCardRemoved?.(msg.timestamp || new Date().toISOString());
      this.listeners.onStatusChange?.({ ...this.currentHardwareStatus });
      return;
    }

    // 3. Evento Push: CARD_INSERTED
    if (msg.type === 'CARD_INSERTED') {
      this.currentHardwareStatus = {
        ...this.currentHardwareStatus,
        readerPresent: true,
        cardPresent: true,
        readerName: msg.readerName || this.currentHardwareStatus.readerName,
        cardType:
          this.currentHardwareStatus.cardType === 'NONE'
            ? 'DNIE_3_0'
            : this.currentHardwareStatus.cardType,
      };
      this.listeners.onCardInserted?.(msg.readerName || 'Lector SmartCard USB');
      this.listeners.onStatusChange?.({ ...this.currentHardwareStatus });
      return;
    }

    // 4. Evento Push: READER_STATUS_CHANGED
    if (msg.type === 'READER_STATUS_CHANGED') {
      const readerPresent =
        typeof msg.readerPresent === 'boolean'
          ? msg.readerPresent
          : Boolean(msg.hardwareStatus?.readerPresent ?? this.currentHardwareStatus.readerPresent);
      const nextReaderName =
        msg.readerName !== undefined
          ? msg.readerName
          : readerPresent
            ? this.currentHardwareStatus.readerName
            : null;
      this.currentHardwareStatus = {
        ...this.currentHardwareStatus,
        readerPresent,
        readerName: readerPresent ? nextReaderName : null,
        ...(readerPresent
          ? {}
          : {
              cardPresent: false,
              cardType: 'NONE',
            }),
      };
      this.listeners.onStatusChange?.({ ...this.currentHardwareStatus });
      return;
    }

    // 5. Respuesta de Error Estructurado
    if (msg.type === 'ERROR' && msg.requestId) {
      const pending = this.pendingRequests.get(msg.requestId);
      if (pending) {
        pending.cleanup();
        this.pendingRequests.delete(msg.requestId);
        const structuredError: KillAgentError = {
          type: 'ERROR',
          requestId: msg.requestId,
          errorCode: msg.errorCode || 'INTERNAL_SERVER_ERROR',
          message: msg.message || 'Error en operación criptográfica local.',
          attemptsRemaining: msg.attemptsRemaining,
        };
        pending.reject(structuredError);
      }
      return;
    }

    // 6. Respuesta correlacionada por requestId
    if (msg.requestId && this.pendingRequests.has(msg.requestId)) {
      const pending = this.pendingRequests.get(msg.requestId)!;
      pending.cleanup();
      this.pendingRequests.delete(msg.requestId);
      pending.resolve(msg);
    }
  }

  private rejectAllPending(err: Error): void {
    for (const [, pending] of this.pendingRequests) {
      pending.cleanup();
      pending.reject(err);
    }
    this.pendingRequests.clear();
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    this.reconnectAttempts++;
    const delay = Math.min(1000 * Math.pow(1.5, this.reconnectAttempts), 10_000);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.isExplicitlyClosed && !this.isConnected()) {
        this.connect().catch(() => {
          // Silencioso en reconexión automática de fondo
        });
      }
    }, delay);
  }
}
