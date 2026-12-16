/*
 * Utilidades de prueba: proveedores de sesión controlados, router en memoria
 * y stubs de fetch con respuestas problem+json (RFC 7807).
 */
import type { ReactElement, ReactNode } from 'react';
import { render, type RenderOptions } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { vi } from 'vitest';
import type { AuthSession } from '../src/types/api';
import { SessionProvider, type SessionContextValue } from '../src/session/SessionContext';
import { saveSession, clearStoredSession } from '../src/session/tokens';

/** Sesión de ejemplo coherente con el seed del backend. */
export type { AuthSession };

export const employeeSession: AuthSession = {
  accessToken:
    'eyJhbGciOiJIUzI1NiJ9.' +
    btoa(JSON.stringify({ sub: 'emp-001', role: 'employee', exp: Math.floor(Date.now() / 1000) + 900 })) +
    '.sig',
  refreshToken: 'refresh-emp-001',
  user: { employeeId: 'emp-001', displayName: 'Empleado Demo', role: 'employee' },
};

export const adminSession: AuthSession = {
  accessToken:
    'eyJhbGciOiJIUzI1NiJ9.' +
    btoa(JSON.stringify({ sub: 'admin-001', role: 'admin', exp: Math.floor(Date.now() / 1000) + 900 })) +
    '.sig',
  refreshToken: 'refresh-admin-001',
  user: { employeeId: 'admin-001', displayName: 'Admin Demo', role: 'admin' },
};

export function jsonResponse(status: number, body: unknown, contentType = 'application/json'): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': contentType },
  });
}

export function problemResponse(status: number, problem: Record<string, unknown>): Response {
  return jsonResponse(status, { status, type: `https://errors.example/${problem.title ?? 'error'}`, ...problem }, 'application/problem+json');
}

/** Stub del fetch global con respuesta única (o secuencia). */
export function stubFetch(...responses: (Response | Error)[]): ReturnType<typeof vi.fn> {
  const queue = [...responses];
  const fetchMock = vi.fn((..._args: unknown[]) => {
    if (queue.length === 0) {
      // Cola agotada: falla ruidosamente para detectar desajustes de orden.
      return Promise.reject(new Error('stubFetch: no quedan respuestas simuladas'));
    }
    const next = queue.length > 1 ? queue.shift() : queue[0];
    if (next instanceof Error) return Promise.reject(next);
    return Promise.resolve(next);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

interface RenderOptionsWithSession {
  /** Valor simulado del contexto de sesión (por defecto: autenticado empleado). */
  session?: Partial<SessionContextValue>;
  sessionStatus?: SessionContextValue['status'];
  route?: string;
  /** Sembrar la sesión en localStorage (para flujos que la leen). */
  storedSession?: AuthSession | null;
}

/** Renderiza con router en memoria y proveedor de sesión. */
export function renderWithProviders(
  ui: ReactElement,
  options: RenderOptionsWithSession & Omit<RenderOptions, 'wrapper'> = {},
) {
  const { route = '/', session, sessionStatus, storedSession, ...renderOptions } = options;
  if (storedSession === undefined) {
    // Por defecto, sesión de empleado activa en localStorage (los hooks la leen).
    saveSession(employeeSession);
  } else if (storedSession === null) {
    clearStoredSession();
  } else {
    saveSession(storedSession);
  }

  const contextValue: SessionContextValue = {
    status: sessionStatus ?? 'authenticated',
    user: employeeSession.user,
    login: vi.fn().mockResolvedValue(undefined),
    logout: vi.fn(),
    acknowledgeExpiry: vi.fn(),
    ...session,
  };

  function Wrapper({ children }: { children: ReactNode }) {
    return (
      <SessionProviderOverride value={contextValue}>
        <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
      </SessionProviderOverride>
    );
  }
  return { ...render(ui, { wrapper: Wrapper, ...renderOptions }) };
}

/**
 * El SessionProvider real dispara la renovación de arranque; para las pruebas
 * de pantallas se usa un proveedor determinista que entrega el valor simulado.
 */
import { createElement } from 'react';
import { SessionContext } from '../src/session/SessionContext';

function SessionProviderOverride({
  value,
  children,
}: {
  value: SessionContextValue;
  children: ReactNode;
}) {
  return createElement(SessionContext.Provider, { value }, children);
}

/** Renderiza la app completa con el proveedor real (smoke / integración). */
export function renderApp(route: string, storedSession: AuthSession | null = null) {
  if (storedSession) saveSession(storedSession);
  else clearStoredSession();
  return render(
    <MemoryRouter initialEntries={[route]}>
      <SessionProvider>
        <AppWithoutRouter />
      </SessionProvider>
    </MemoryRouter>,
  );
}

// Evita el import circular: App se importa aquí abajo.
import App from '../src/App';
function AppWithoutRouter() {
  return <App />;
}
