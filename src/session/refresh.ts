/*
 * Renovación silenciosa del access token (FR1.2, decisión Q3).
 * Un único vuelo: si varias peticiones reciben 401 a la vez, todas esperan
 * la misma renovación. El nuevo par de tokens (rotación) se persiste.
 */
import { authApi } from '../api/auth';
import { ApiError } from '../api/errorTypes';
import { getRefreshToken, saveSession } from './tokens';
import type { AuthSession } from '../types/api';

export type RefreshOutcome =
  | { ok: true; session: AuthSession }
  | { ok: false; definitive: boolean };

let inFlight: Promise<RefreshOutcome> | null = null;

/** Indica si ya hay una renovación en curso. */
export function isRefreshInFlight(): boolean {
  return inFlight !== null;
}

/**
 * Renueva el par de tokens. Resultado:
 * - ok: sesión nueva persistida (tokens rotados).
 * - !ok definitive: el refresh token ya no sirve (401/400) → "Sesión expirada".
 * - !ok !definitive: fallo transitorio (red/5xx) → la sesión puede reintentarse.
 */
export function refreshSession(): Promise<RefreshOutcome> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    return Promise.resolve({ ok: false, definitive: true });
  }
  if (!inFlight) {
    inFlight = authApi
      .refresh(refreshToken)
      .then((session) => {
        saveSession(session);
        return { ok: true, session } as RefreshOutcome;
      })
      .catch((error: unknown) => {
        const status = error instanceof ApiError ? error.status : 0;
        // 401/400: token malformado, expirado o consumido → definitivo.
        return { ok: false, definitive: status === 401 || status === 400 } as RefreshOutcome;
      })
      .finally(() => {
        inFlight = null;
      });
  }
  return inFlight;
}
