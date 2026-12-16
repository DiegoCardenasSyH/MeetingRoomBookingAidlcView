/*
 * Cliente HTTP del SPA (FR10.1 / NFR2.1).
 *
 * - Base '/api/' (mismo origen; en producción el nginx del SPA hace el proxy,
 *   en desarrollo Vite lo hace).
 * - Cabecera 'Authorization: Bearer <accessToken>' en rutas protegidas.
 * - Cabecera 'Idempotency-Key' (UUID) en POST /bookings, única por intento.
 * - Errores RFC 7807 (application/problem+json) mapeados a ApiError tipado,
 *   con las extensiones del backend (errors, conflictingBooking, suggestions,
 *   blockingBookings) expuestas para la UI.
 * - Renovación silenciosa: ante 401 se intenta un refresh único y se reenvía
 *   la petición una vez (las escrituras son idempotentes por clave o por
 *   verbo; no hay reintentos automáticos ante 5xx ni fallos de red).
 */
import type { ApiErrorExtensions } from './errorTypes';
import { ApiError } from './errorTypes';
import { getAccessToken } from '../session/tokens';
import { refreshSession } from '../session/refresh';

export const API_BASE = '/api';

export interface RequestOptions {
  /** Cuerpo JSON (se serializa; añade Content-Type). */
  body?: unknown;
  /** Parámetros de query; los valores undefined/null se omiten. */
  query?: Record<string, string | number | undefined | null>;
  /** Cabeceras adicionales (p. ej. Idempotency-Key explícita). */
  headers?: Record<string, string>;
  /** Adjuntar Authorization (por defecto: true salvo rutas de auth). */
  auth?: boolean;
}

function buildUrl(path: string, query?: RequestOptions['query']): string {
  let url = `${API_BASE}${path}`;
  if (query) {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        params.set(key, String(value));
      }
    }
    const qs = params.toString();
    if (qs) url += `?${qs}`;
  }
  return url;
}

/** Rutas públicas de autenticación: no llevan Authorization. */
function isAuthPath(path: string): boolean {
  return path.startsWith('/auth/');
}

function uuid(): string {
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === 'function') return c.randomUUID();
  // Reserva compatible (RFC 4122 v4) para entornos sin randomUUID.
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Parsea un cuerpo de error. Si es problem+json se mapean título, detalle y
 * extensiones; si no, se produce un error genérico con el status.
 */
async function toApiError(response: Response, fallbackTitle: string): Promise<ApiError> {
  let title = fallbackTitle;
  let detail: string | undefined;
  let extensions: ApiErrorExtensions = {};
  let contentType = '';
  try {
    contentType = response.headers.get('content-type') ?? '';
  } catch {
    /* cabeceras no disponibles: se ignora */
  }
  try {
    const text = await response.text();
    if (text) {
      if (contentType.includes('application/problem+json')) {
        const problem = JSON.parse(text) as Record<string, unknown>;
        if (typeof problem.title === 'string') title = problem.title;
        if (typeof problem.detail === 'string') detail = problem.detail;
        if (Array.isArray(problem.errors)) extensions.errors = problem.errors as string[];
        if (problem.conflictingBooking) {
          extensions.conflictingBooking = problem.conflictingBooking as ApiErrorExtensions['conflictingBooking'];
        }
        if (Array.isArray(problem.suggestions)) {
          extensions.suggestions = problem.suggestions as ApiErrorExtensions['suggestions'];
        }
        if (Array.isArray(problem.blockingBookings)) {
          extensions.blockingBookings = problem.blockingBookings as ApiErrorExtensions['blockingBookings'];
        }
      } else {
        detail = undefined;
      }
    }
  } catch {
    /* cuerpo ilegible: se mantiene el error genérico */
  }
  return new ApiError(response.status, title, detail, extensions);
}

/** Mensaje amable para errores de red sin exponer detalles internos. */
function networkError(): ApiError {
  return new ApiError(
    0,
    'Error de conexión',
    'No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo de nuevo.',
  );
}

/**
 * Realiza una petición HTTP al backend con el contrato descrito arriba.
 * Devuelve el JSON parseado (o undefined para 204).
 */
export async function request<T>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
  const { body, query, headers = {} } = options;
  const wantsAuth = options.auth !== false && !isAuthPath(path);
  const token = wantsAuth ? getAccessToken() : null;

  const finalHeaders: Record<string, string> = { ...headers };
  if (body !== undefined) finalHeaders['Content-Type'] = 'application/json';
  if (token) finalHeaders.Authorization = `Bearer ${token}`;
  // Idempotency-Key única por intento en la creación de reservas (FR4.1).
  if (method === 'POST' && path === '/bookings' && !finalHeaders['Idempotency-Key']) {
    finalHeaders['Idempotency-Key'] = uuid();
  }

  let response: Response;
  try {
    response = await fetch(buildUrl(path, query), {
      method,
      headers: finalHeaders,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw networkError();
  }

  if (response.ok) {
    if (response.status === 204) return undefined as T;
    try {
      return (await response.json()) as T;
    } catch {
      // 200/201 sin cuerpo JSON legible: se entrega undefined.
      return undefined as T;
    }
  }

  // 401 con sesión activa: un único intento de renovación silenciosa y reenvío.
  if (response.status === 401 && token && path !== '/auth/refresh') {
    const outcome = await refreshSession();
    if (outcome.ok) {
      try {
        response = await fetch(buildUrl(path, query), {
          method,
          headers: { ...finalHeaders, Authorization: `Bearer ${getAccessToken() ?? ''}` },
          body: body !== undefined ? JSON.stringify(body) : undefined,
        });
      } catch {
        throw networkError();
      }
      if (response.ok) {
        if (response.status === 204) return undefined as T;
        try {
          return (await response.json()) as T;
        } catch {
          return undefined as T;
        }
      }
    } else {
      // La renovación falló: la sesión deja de ser utilizable (Q3 → "Sesión expirada").
      notifySessionExpired();
    }
  }

  throw await toApiError(response, fallbackTitleFor(response.status));
}

function fallbackTitleFor(status: number): string {
  switch (status) {
    case 400:
      return 'Solicitud no válida';
    case 401:
      return 'No autenticado';
    case 403:
      return 'Acceso denegado';
    case 404:
      return 'No encontrado';
    case 409:
      return 'Conflicto';
    case 429:
      return 'Demasiadas solicitudes';
    case 503:
      return 'Servicio no disponible';
    default:
      return status >= 500 ? 'Error del servidor' : 'Error inesperado';
  }
}

type ExpiredListener = () => void;
let expiredListener: ExpiredListener | null = null;

/** El proveedor de sesión registra el callback para el estado "Sesión expirada". */
export function onSessionExpired(listener: ExpiredListener | null): void {
  expiredListener = listener;
}

function notifySessionExpired(): void {
  // La renovación falló: la sesión deja de ser utilizable en la UI.
  expiredListener?.();
}
