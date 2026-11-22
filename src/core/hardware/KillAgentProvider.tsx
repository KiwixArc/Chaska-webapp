/* eslint-disable react-refresh/only-export-components */
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type {
  AuthChallengePayload,
  DocumentDigestPayload,
  HardwareStatus,
  KillAgentError,
  SignAuthChallengeOptions,
  SignDocumentDigestParams,
} from './killAgent.types';
import { isKillAgentError, KillAgentClient } from './killAgentClient';

interface KillAgentContextValue {
  isConnected: boolean;
  wsConnectionId: string | null;
  hardwareStatus: HardwareStatus;
  isCardReady: boolean;
  isCheckingHardware: boolean;
  lastError: KillAgentError | null;
  clearError: () => void;
  retryConnection: () => Promise<HardwareStatus | null>;
  queryHardwareStatus: () => Promise<HardwareStatus | null>;
  signAuthChallenge: (
    nonce: string,
    options?: number | SignAuthChallengeOptions
  ) => Promise<AuthChallengePayload>;
  signDocumentDigest: (params: SignDocumentDigestParams) => Promise<DocumentDigestPayload>;
  cancelActiveOperation: (requestId?: string) => void;
  registerKillSwitchHandler: (handler: () => void) => () => void;
  registerCardInsertedHandler: (handler: () => void) => () => void;
}

const KillAgentContext = createContext<KillAgentContextValue | undefined>(undefined);

export const KillAgentProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [client] = useState(() => new KillAgentClient());
  const [isConnected, setIsConnected] = useState(false);
  const [wsConnectionId, setWsConnectionId] = useState<string | null>(null);
  const [isCheckingHardware, setIsCheckingHardware] = useState(true);
  const [hardwareStatus, setHardwareStatus] = useState<HardwareStatus>({
    readerPresent: false,
    cardPresent: false,
    readerName: null,
    cardType: 'NONE',
    isMock: false,
  });
  const [lastError, setLastError] = useState<KillAgentError | null>(null);

  const killSwitchHandlersRef = useRef<Set<() => void>>(new Set());
  const cardInsertedHandlersRef = useRef<Set<() => void>>(new Set());

  useEffect(() => {
    client.setListeners({
      onConnected: (connId, status) => {
        setIsConnected(true);
        setWsConnectionId(connId);
        setHardwareStatus({ ...status });
        setIsCheckingHardware(false);
      },
      onDisconnected: () => {
        setIsConnected(false);
        setWsConnectionId(null);
        setHardwareStatus({
          readerPresent: false,
          cardPresent: false,
          readerName: null,
          cardType: 'NONE',
          isMock: false,
        });
        setIsCheckingHardware(false);
      },
      onStatusChange: (status) => {
        setHardwareStatus({ ...status });
      },
      onCardInserted: () => {
        cardInsertedHandlersRef.current.forEach((handler) => handler());
      },
      onCardRemoved: () => {
        killSwitchHandlersRef.current.forEach((handler) => handler());
      },
    });

    const connectTimer = window.setTimeout(() => {
      client
        .connect()
        .catch(() => {
          // Si el daemon local no está activo al arrancar, mantenemos reconexión pasiva
        })
        .finally(() => {
          setIsCheckingHardware(false);
        });
    }, 0);

    return () => {
      window.clearTimeout(connectTimer);
      client.disconnect();
    };
  }, [client]);

  const retryConnection = useCallback(async (): Promise<HardwareStatus | null> => {
    setIsCheckingHardware(true);
    setLastError(null);

    try {
      if (client.isConnected()) {
        return await client.queryHardwareStatus();
      }
      return await client.connect();
    } catch {
      return null;
    } finally {
      setIsCheckingHardware(false);
    }
  }, [client]);

  const queryHardwareStatus = useCallback(async (): Promise<HardwareStatus | null> => {
    if (!client.isConnected()) {
      return null;
    }
    setIsCheckingHardware(true);
    try {
      return await client.queryHardwareStatus();
    } catch {
      return null;
    } finally {
      setIsCheckingHardware(false);
    }
  }, [client]);

  const signAuthChallenge = useCallback(
    async (
      nonce: string,
      options?: number | SignAuthChallengeOptions
    ): Promise<AuthChallengePayload> => {
      setLastError(null);
      try {
        return await client.signAuthChallenge(nonce, options);
      } catch (err: unknown) {
        if (isKillAgentError(err)) {
          setLastError(err);
        }
        throw err;
      }
    },
    [client]
  );

  const signDocumentDigest = useCallback(
    async (params: SignDocumentDigestParams): Promise<DocumentDigestPayload> => {
      setLastError(null);
      try {
        return await client.signDocumentDigest(params);
      } catch (err: unknown) {
        if (isKillAgentError(err)) {
          setLastError(err);
        }
        throw err;
      }
    },
    [client]
  );

  const cancelActiveOperation = useCallback(
    (requestId?: string) => {
      client.cancelActiveOperation(requestId);
    },
    [client]
  );

  const registerKillSwitchHandler = useCallback((handler: () => void) => {
    killSwitchHandlersRef.current.add(handler);
    return () => {
      killSwitchHandlersRef.current.delete(handler);
    };
  }, []);

  const registerCardInsertedHandler = useCallback((handler: () => void) => {
    cardInsertedHandlersRef.current.add(handler);
    return () => {
      cardInsertedHandlersRef.current.delete(handler);
    };
  }, []);

  const clearError = useCallback(() => setLastError(null), []);

  const value = useMemo<KillAgentContextValue>(
    () => ({
      isConnected,
      wsConnectionId,
      hardwareStatus,
      isCardReady: isConnected && hardwareStatus.cardPresent,
      isCheckingHardware,
      lastError,
      clearError,
      retryConnection,
      queryHardwareStatus,
      signAuthChallenge,
      signDocumentDigest,
      cancelActiveOperation,
      registerKillSwitchHandler,
      registerCardInsertedHandler,
    }),
    [
      isConnected,
      wsConnectionId,
      hardwareStatus,
      isCheckingHardware,
      lastError,
      clearError,
      retryConnection,
      queryHardwareStatus,
      signAuthChallenge,
      signDocumentDigest,
      cancelActiveOperation,
      registerKillSwitchHandler,
      registerCardInsertedHandler,
    ]
  );

  return <KillAgentContext.Provider value={value}>{children}</KillAgentContext.Provider>;
};

export function useKillAgent(): KillAgentContextValue {
  const context = useContext(KillAgentContext);
  if (!context) {
    throw new Error('useKillAgent debe utilizarse dentro de un <KillAgentProvider>');
  }
  return context;
}
