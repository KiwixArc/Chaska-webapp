/**
 * Configuración centralizada de entorno para Ch'asca WebApp
 * Zero Trust Architecture (NIST SP 800-207) & PKCS#11 DNIe 3.0
 */

const customKillAgentUrl = import.meta.env.VITE_KILL_AGENT_WS_URL?.trim() || '';

export const ENV = {
  /**
   * URL base del Backend Ch'asca IAM REST API
   * En desarrollo se usa '' (relativa) para aprovechar el proxy de Vite y evitar problemas de CORS.
   * Dev con proxy: '' -> Vite redirige a http://localhost:8080
   * Prod: https://api.chasca.ngo (vía VITE_API_BASE_URL)
   */
  API_BASE_URL: import.meta.env.VITE_API_BASE_URL || '',

  /**
   * Endpoint Loopback estricto para el daemon local KILLAgent.
   * Según la especificación W3C Secure Contexts, las páginas servidas sobre HTTPS en producción
   * tienen permitido conectarse directamente a ws://127.0.0.1:3000 sin requerir certificados autofirmados.
   * El cliente realiza descubrimiento bidireccional (ws <-> wss) sobre loopback y recuerda el esquema exitoso.
   */
  KILL_AGENT_WS_URL: customKillAgentUrl || 'ws://127.0.0.1:3000',

  /**
   * Endpoint alternativo WSS cuando KILLAgent se ejecuta con KILLAGENT_SECURE_WSS=true
   * (usado en el descubrimiento bidireccional automático sobre loopback).
   */
  KILL_AGENT_WSS_FALLBACK_URL: 'wss://127.0.0.1:3000',

  HAS_CUSTOM_KILLAGENT_URL: Boolean(customKillAgentUrl),

  /**
   * Intervalo de Heartbeat de sesión de tarjeta inteligente (30-45 segundos según guía IAM)
   */
  HARDWARE_HEARTBEAT_INTERVAL_MS: 35_000,

  /**
   * Timeout por defecto para peticiones HTTP REST
   */
  API_TIMEOUT_MS: 15_000,
} as const;

