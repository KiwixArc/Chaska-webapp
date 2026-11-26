/**
 * Tipos y contratos del protocolo WebSocket local KILLAgent (Loopback 127.0.0.1:3000)
 * Basado en FRONTEND_INTEGRATION_GUIDE.md
 */

export type CardType = 'NONE' | 'DNIE_2_0' | 'DNIE_3_0' | 'UNKNOWN';

export interface HardwareStatus {
  readerPresent: boolean;
  cardPresent: boolean;
  readerName: string | null;
  cardType: CardType;
  isMock: boolean;
}

export type KillAgentErrorCode =
  | 'PIN_INCORRECT'
  | 'PIN_LOCKED'
  | 'PIN_TIMEOUT'
  | 'CARD_NOT_PRESENT'
  | 'USER_CANCELLED'
  | 'PKCS11_ERROR'
  | 'CERTIFICATE_EXPIRED'
  | 'OPERATION_IN_PROGRESS'
  | 'UNAUTHORIZED_ORIGIN'
  | 'MALFORMED_REQUEST'
  | 'INVALID_SIGNING_INTENT'
  | 'INTERNAL_SERVER_ERROR';

export interface SignedIntentEnvelope {
  payloadBase64Url: string;
  signatureBase64Url: string;
  algorithm: string;
  keyId: string;
}

export interface SigningCertificateResponse {
  requestId: string;
  certificatePem: string | null;
  certificateDni: string | null;
  certificateSerialNumber: string | null;
}

export interface KillAgentError {
  type: 'ERROR';
  requestId: string;
  errorCode: KillAgentErrorCode;
  message: string;
  attemptsRemaining?: number | null;
}

export interface AuthChallengeCertificateMetadata {
  dni: string;
  fullName: string;
  certificateSerialNumber: string;
  validTo: string;
  readerName?: string;
  cardType?: string;
  cardAtr?: string;
}

export interface AuthChallengePayload {
  nonce: string;
  signedNonce: string;
  clientCertificatePem: string;
  wsConnectionId: string;
  metadata?: AuthChallengeCertificateMetadata;
}

export interface DocumentDigestPayload {
  slotId: string;
  certificateDni: string;
  documentHash: string;
  signatureValue: string;
  signerSubjectDn: string;
  certificateSerialNumber: string;
  clientCertificatePem: string;
}

export interface SignAuthChallengeOptions {
  timeoutMs?: number;
  waitForCard?: boolean;
  operationTitle?: string;
  operationDescription?: string;
  signal?: AbortSignal;
  signingIntent?: SignedIntentEnvelope;
}

export interface SignDocumentDigestParams {
  slotId: string;
  documentHash: string;
  documentTitle: string;
  signerRole?: string;
  signingIntent?: SignedIntentEnvelope;
}

export interface KillAgentEventCallbacks {
  onStatusChange?: (status: HardwareStatus) => void;
  onCardInserted?: (readerName: string) => void;
  onCardRemoved?: (timestamp: string) => void;
  onConnected?: (connectionId: string, status: HardwareStatus) => void;
  onDisconnected?: () => void;
}

