/**
 * Session store (FR1.1, FR1.3-FR1.5, NFR2.1, NFR2.4; decision Q3).
 *
 * Storage decision (Q3): the access token lives ONLY in module memory
 * (never persisted); the refresh token is persisted in `localStorage` under
 * the app keys below so the session survives reloads. A failed refresh
 * rotation destroys the whole session before the login screen is shown
 * (NFR2.4). The `mrbooking.accessToken` key is intentionally never written.
 */

import { configureApi } from '../api/client';
import { login as loginRequest, refresh as refreshRequest } from '../api/endpoints';
import type { User } from './types';

/** App-owned storage keys (Q3). The access key is reserved, never written. */
export const STORAGE_KEYS = {
  accessToken: 'mrbooking.accessToken',
  refreshToken: 'mrbooking.refreshToken',
} as const;

/** Access token: memory only (NFR2.1). */
let accessToken: string | null = null;
let currentUser: User | null = null;

/** Deduplicates concurrent rotations so parallel 401s refresh at most once. */
let refreshInFlight: Promise<boolean> | null = null;

type SessionListener = () => void;
const listeners = new Set<SessionListener>();

/** Listeners invoked ONLY on a forced sign-out (failed refresh, FR1.3). */
const expiryListeners = new Set<SessionListener>();

function notify(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function onSessionChange(listener: SessionListener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** App-level hook for the "redirect to E1" behavior of FR1.3. */
export function onSessionExpired(listener: SessionListener): () => void {
  expiryListeners.add(listener);
  return () => expiryListeners.delete(listener);
}

/** Removes every trace of the session: memory tokens, user and storage. */
export function logout(): void {
  accessToken = null;
  currentUser = null;
  window.localStorage.removeItem(STORAGE_KEYS.refreshToken);
  window.localStorage.removeItem(STORAGE_KEYS.accessToken);
  notify();
}

export function getAccessToken(): string | null {
  return accessToken;
}

export function getUser(): User | null {
  return currentUser;
}

/**
 * POST /auth/login with the single identifier field (FR1.1): values
 * containing '@' are sent as `email`, anything else as `employeeId`.
 * On success the token pair is stored per Q3.
 */
export async function login(identifier: string, password: string): Promise<User> {
  const payload = identifier.includes('@')
    ? { email: identifier, password }
    : { employeeId: identifier, password };
  const result = await loginRequest(payload);
  accessToken = result.accessToken;
  currentUser = result.user;
  window.localStorage.setItem(STORAGE_KEYS.refreshToken, result.refreshToken);
  notify();
  return result.user;
}

/**
 * Single refresh rotation (FR1.3): POST /auth/refresh with the stored
 * refresh token, storing the rotated pair. Returns false on any failure
 * (the caller decides the UX); never loops.
 */
export async function refreshSession(): Promise<boolean> {
  if (refreshInFlight) {
    return refreshInFlight;
  }
  const stored = window.localStorage.getItem(STORAGE_KEYS.refreshToken);
  if (!stored) {
    return false;
  }
  refreshInFlight = (async () => {
    try {
      const result = await refreshRequest({ refreshToken: stored });
      accessToken = result.accessToken;
      currentUser = result.user;
      window.localStorage.setItem(STORAGE_KEYS.refreshToken, result.refreshToken);
      notify();
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

/**
 * Client-level 401 handler (FR1.3, NFR2.4): one rotation attempt; on
 * failure the whole session is destroyed BEFORE the caller retries or the
 * login screen appears. Resolves true when the original request may retry.
 */
export async function handleUnauthorized(): Promise<boolean> {
  const ok = await refreshSession();
  if (!ok) {
    logout();
    for (const listener of expiryListeners) {
      listener();
    }
  }
  return ok;
}

/**
 * FR1.4: on app start, restores the session from the persisted refresh
 * token. Resolves the user when the rotation succeeds, otherwise null
 * (storage left clean for the login screen).
 */
export async function restoreSession(): Promise<User | null> {
  if (accessToken && currentUser) {
    return currentUser;
  }
  const ok = await refreshSession();
  if (!ok) {
    return null;
  }
  return currentUser;
}

// Wire the session into the shared HTTP client (FR9.1): automatic Bearer
// header and the single-rotation 401 policy above.
configureApi({ getAccessToken, onUnauthorized: handleUnauthorized });
