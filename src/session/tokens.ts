/*
 * Almacenamiento de la sesión (FR1.2).
 * Los tokens se guardan en localStorage bajo una clave propia; el access
 * token se renueva silenciosamente vía POST /auth/refresh con rotación.
 */
import type { AuthSession, User } from '../types/api';

const STORAGE_KEY = 'mrb.session.v1';

export interface StoredSession extends AuthSession {}

export function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (
      typeof parsed.accessToken === 'string' &&
      typeof parsed.refreshToken === 'string' &&
      parsed.user &&
      typeof parsed.user.employeeId === 'string' &&
      typeof parsed.user.role === 'string'
    ) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveSession(session: AuthSession): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  } catch {
    // localStorage no disponible (modo privado): la sesión vive solo en memoria.
  }
}

export function clearStoredSession(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* sin almacenamiento: nada que limpiar */
  }
}

export function getAccessToken(): string | null {
  return loadStoredSession()?.accessToken ?? null;
}

export function getRefreshToken(): string | null {
  return loadStoredSession()?.refreshToken ?? null;
}

export function getStoredUser(): User | null {
  return loadStoredSession()?.user ?? null;
}

/**
 * Expiración (ms) decodificada del payload del JWT, o null si no es
 * interpretable. Solo lectura: la validación real la hace la API.
 */
export function tokenExpiryMs(token: string): number | null {
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(base64)) as { exp?: unknown };
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}
