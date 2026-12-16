/*
 * Contexto de sesión (FR1.1–FR1.3).
 * Estados: booting (arranque), authenticated, expired ("Sesión expirada",
 * solo cuando la renovación también falla — Q3) y anonymous.
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { User } from '../types/api';
import { authApi } from '../api/auth';
import { isApiError } from '../api/errorTypes';
import { onSessionExpired } from '../api/client';
import {
  clearStoredSession,
  getAccessToken,
  loadStoredSession,
  saveSession,
  tokenExpiryMs,
} from './tokens';
import { refreshSession } from './refresh';

export type SessionStatus = 'booting' | 'authenticated' | 'expired' | 'anonymous';

export interface SessionContextValue {
  status: SessionStatus;
  user: User | null;
  /** Inicia sesión con correo o ID de empleado + contraseña (FR1.1). */
  login: (identifier: string, password: string) => Promise<void>;
  /** Cierra la sesión localmente (no existe endpoint de logout en la API). */
  logout: () => void;
  /** Botón "Volver a ingresar" del estado "Sesión expirada". */
  acknowledgeExpiry: () => void;
}

const SessionContext = createContext<SessionContextValue | null>(null);
export { SessionContext };

/** Refuerzo (1 min antes de la expiración real). */
const PROACTIVE_REFRESH_MARGIN_MS = 60_000;

export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionStatus>('booting');
  const [user, setUser] = useState<User | null>(() => getAccessToken() ? loadStoredUserSafe() : null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /** Programa la renovación proactiva justo antes de la expiración del access. */
  const scheduleProactiveRefresh = useCallback(() => {
    clearTimer();
    const access = getAccessToken();
    if (!access) return;
    const exp = tokenExpiryMs(access);
    if (exp === null) return;
    const delay = Math.max(exp - Date.now() - PROACTIVE_REFRESH_MARGIN_MS, 0);
    timerRef.current = setTimeout(() => {
      void refreshSession().then((outcome) => {
        if (outcome.ok) {
          setStatus('authenticated');
        } else {
          if (outcome.definitive) clearStoredSession();
          setUser(null);
          setStatus('expired');
        }
      });
    }, delay);
  }, [clearTimer]);

  // Arranque: sesión almacenada → renovación silenciosa; sin sesión → login.
  useEffect(() => {
    let cancelled = false;
    const stored = loadStoredSession();
    if (!stored) {
      setUser(null);
      setStatus('anonymous');
      return undefined;
    }
    void refreshSession().then((outcome) => {
      if (cancelled) return;
      if (outcome.ok) {
        setUser(outcome.session.user);
        setStatus('authenticated');
        return;
      }
      if (!outcome.definitive) {
        // Fallo transitorio (p. ej. red caída): conservar el access si aún
        // puede ser válido; si ya expiró, la sesión no es utilizable.
        const access = getAccessToken();
        const exp = access ? tokenExpiryMs(access) : null;
        const stillValid = exp === null ? Boolean(access) : exp > Date.now();
        if (stillValid) {
          setUser(loadStoredUserSafe());
          setStatus('authenticated');
          return;
        }
      }
      clearStoredSession();
      setUser(null);
      setStatus('expired');
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // El cliente API avisa cuando la renovación en caliente también falla.
  useEffect(() => {
    onSessionExpired(() => {
      clearStoredSession();
      setUser(null);
      setStatus('expired');
    });
    return () => onSessionExpired(null);
  }, []);

  // Renovación proactiva mientras la sesión está activa.
  useEffect(() => {
    if (status === 'authenticated') {
      scheduleProactiveRefresh();
      return clearTimer;
    }
    clearTimer();
    return undefined;
  }, [status, scheduleProactiveRefresh, clearTimer]);

  const login = useCallback(
    async (identifier: string, password: string) => {
      const trimmed = identifier.trim();
      const input = trimmed.includes('@')
        ? { email: trimmed, password }
        : { employeeId: trimmed, password };
      const session = await authApi.login(input);
      saveSession(session);
      setUser(session.user);
      setStatus('authenticated');
    },
    [],
  );

  const logout = useCallback(() => {
    clearStoredSession();
    clearTimer();
    setUser(null);
    setStatus('anonymous');
  }, [clearTimer]);

  const acknowledgeExpiry = useCallback(() => {
    clearStoredSession();
    clearTimer();
    setUser(null);
    setStatus('anonymous');
  }, [clearTimer]);

  const value = useMemo<SessionContextValue>(
    () => ({ status, user, login, logout, acknowledgeExpiry }),
    [status, user, login, logout, acknowledgeExpiry],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

function loadStoredUserSafe(): User | null {
  try {
    return loadStoredSession()?.user ?? null;
  } catch {
    return null;
  }
}

export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession debe usarse dentro de SessionProvider');
  return ctx;
}

/** Clasifica un error de login para la pantalla (FR1.1). */
export function isInvalidCredentialsError(error: unknown): boolean {
  return isApiError(error) && error.status === 401;
}
