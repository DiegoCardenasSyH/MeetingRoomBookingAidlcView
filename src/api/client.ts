/**
 * Shared HTTP client (FR9.1, CON2).
 *
 * Single gateway for every API call:
 * - Base URL per environment: `VITE_API_BASE_URL` (default `/api`), which in
 *   development rides the Vite proxy to `http://localhost:3000` (CON6, Q2).
 * - `Authorization: Bearer` injected automatically from the session module.
 * - `Idempotency-Key` header support (route 9 requires it).
 * - Non-2xx responses parsed as RFC 7807 ProblemDetails and thrown as a typed
 *   `ApiError` (never a silent failure).
 * - On 401 of an authenticated call the session's single refresh rotation is
 *   attempted once and the original request retried once (FR1.3, ASM2);
 *   `/auth/*` paths never trigger the rotation.
 */

import { parseProblemDetails } from '../domain/problemDetails';
import type { ProblemDetails } from '../domain/types';

/** Error carrying the parsed RFC 7807 problem and the HTTP status. */
export class ApiError extends Error {
  readonly status: number;
  readonly problem: ProblemDetails;

  constructor(status: number, problem: ProblemDetails) {
    super(problem.detail ?? problem.title);
    this.name = 'ApiError';
    this.status = status;
    this.problem = problem;
  }
}

export interface ApiClientConfig {
  /** Returns the current in-memory access token, or null when signed out. */
  getAccessToken: () => string | null;
  /**
   * Session-owned 401 handler (FR1.3): attempts the single refresh rotation.
   * Resolves true when the caller should retry the original request.
   */
  onUnauthorized: () => Promise<boolean>;
}

const defaultConfig: ApiClientConfig = {
  getAccessToken: () => null,
  onUnauthorized: async () => false,
};

let clientConfig: ApiClientConfig = defaultConfig;

/** Wires the session module into the client (called once at session init). */
export function configureApi(config: ApiClientConfig): void {
  clientConfig = config;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
  /** JSON body; serialized automatically. */
  body?: unknown;
  /** Adds the `Idempotency-Key` header (POST /bookings). */
  idempotencyKey?: string;
  /** Query string starting with '?' (already encoded/clamped by helpers). */
  query?: string;
  /** Internal: the request is already the single post-refresh retry. */
  isRetry?: boolean;
  /** Reads the body as text instead of JSON (metrics endpoint). */
  text?: boolean;
}

function baseUrl(): string {
  return import.meta.env.VITE_API_BASE_URL ?? '/api';
}

function buildHeaders(options: RequestOptions, accessToken: string | null): Headers {
  const headers = new Headers({ Accept: 'application/json' });
  if (options.body !== undefined) {
    headers.set('Content-Type', 'application/json');
  }
  if (accessToken) {
    headers.set('Authorization', `Bearer ${accessToken}`);
  }
  if (options.idempotencyKey) {
    headers.set('Idempotency-Key', options.idempotencyKey);
  }
  return headers;
}

async function execute<T>(path: string, options: RequestOptions): Promise<T> {
  const url = `${baseUrl()}${path}${options.query ?? ''}`;
  let response: Response;
  try {
    response = await fetch(url, {
      method: options.method ?? 'GET',
      headers: buildHeaders(options, clientConfig.getAccessToken()),
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
  } catch (cause) {
    // Network-level failure: surfaced, never swallowed (Construction rules).
    throw new ApiError(0, {
      type: 'about:blank',
      title: 'Network Error',
      status: 0,
      detail: cause instanceof Error ? cause.message : 'Network request failed',
    });
  }

  if (!response.ok) {
    const status = response.status;
    const rawBody = await response.json().catch(() => undefined);
    const problem = parseProblemDetails(status, rawBody);
    const isAuthPath = path.startsWith('/auth/');
    if (status === 401 && !isAuthPath && !options.isRetry) {
      // FR1.3: one refresh attempt, then one retry of the original request.
      const refreshed = await clientConfig.onUnauthorized();
      if (refreshed) {
        return execute<T>(path, { ...options, isRetry: true });
      }
    }
    throw new ApiError(status, problem);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  const contentType = response.headers.get('content-type') ?? '';
  if (options.text || !contentType.includes('json')) {
    const body = await response.text();
    return (options.text ? body : undefined) as T;
  }
  return (await response.json()) as T;
}

/** Performs a JSON API call and parses the typed response. */
export function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  return execute<T>(path, options);
}

/** Performs an API call expecting a plain-text body (route 23: /metrics). */
export function apiText(path: string): Promise<string> {
  return execute<string>(path, { text: true });
}
