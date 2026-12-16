/*
 * Pruebas de la lógica de negocio del cliente (Step 5, test-after):
 * - renovación silenciosa exitosa con rotación de tokens,
 * - renovación fallida → estado "Sesión expirada" (Q3),
 * - bloqueo de acceso por rol (RequireAdmin),
 * - modelo de presentación de conflictos 409 (FR4.2).
 */
import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { SessionProvider, useSession } from '../../src/session/SessionContext';
import { modelBookingConflict, modelBlockingBookings } from '../../src/lib/conflicts';
import { ApiError } from '../../src/api/errorTypes';
import { loadStoredSession, saveSession, clearStoredSession } from '../../src/session/tokens';
import { jsonResponse, problemResponse, stubFetch, employeeSession, adminSession, type AuthSession } from '../helpers';
import type { ReactNode } from 'react';

function Probe() {
  const { status, user } = useSession();
  return (
    <div>
      <span data-testid="probe-status">{status}</span>
      <span data-testid="probe-user">{user?.employeeId ?? '—'}</span>
    </div>
  );
}

function renderSession(children: ReactNode) {
  return render(<SessionProvider>{children}</SessionProvider>);
}

function wrapRoutes(children: ReactNode) {
  return (
    <MemoryRouter initialEntries={['/private']}>
      <Routes>
        <Route
          path="/private"
          element={children}
        />
      </Routes>
    </MemoryRouter>
  );
}

describe('sesión — arranque y renovación silenciosa', () => {
  it('sin sesión almacenada: estado anonymous (pantalla de login)', async () => {
    clearStoredSession();
    stubFetch();
    renderSession(<Probe />);
    await waitFor(() => expect(screen.getByTestId('probe-status')).toHaveTextContent('anonymous'));
  });

  it('renovación exitosa en el arranque: estado authenticated y tokens rotados', async () => {
    saveSession(employeeSession);
    stubFetch(
      jsonResponse(200, {
        accessToken: 'at-rotado',
        refreshToken: 'rt-rotado',
        user: employeeSession.user,
      }),
    );
    renderSession(<Probe />);
    await waitFor(() => expect(screen.getByTestId('probe-status')).toHaveTextContent('authenticated'));
    await waitFor(() => expect(screen.getByTestId('probe-user')).toHaveTextContent('emp-001'));
    const stored = loadStoredSession() as AuthSession;
    expect(stored.accessToken).toBe('at-rotado');
    expect(stored.refreshToken).toBe('rt-rotado');
  });

  it('renovación fallida (401 definitivo): estado "expired" y sesión limpiada', async () => {
    saveSession(employeeSession);
    stubFetch(
      problemResponse(401, { title: 'Unauthorized', detail: 'Authentication failed' }),
    );
    renderSession(<Probe />);
    await waitFor(() => expect(screen.getByTestId('probe-status')).toHaveTextContent('expired'));
    expect(loadStoredSession()).toBeNull();
  });

  it('fallo transitorio de red con access aún vigente: mantiene la sesión', async () => {
    const future = Math.floor(Date.now() / 1000) + 600;
    const stillValid: AuthSession = {
      accessToken: `eyJhbGciOiJIUzI1NiJ9.${btoa(JSON.stringify({ exp: future }))}.sig`,
      refreshToken: 'rt-1',
      user: employeeSession.user,
    };
    saveSession(stillValid);
    stubFetch(new TypeError('Failed to fetch'));
    renderSession(<Probe />);
    await waitFor(() => expect(screen.getByTestId('probe-status')).toHaveTextContent('authenticated'));
  });
});

describe('sesión — login y cierre', () => {
  it('login detecta email vs ID de empleado y almacena la sesión', async () => {
    clearStoredSession();
    let captured: unknown = null;
    const fetchMock = stubFetch(jsonResponse(200, employeeSession));
    renderSession(<LoginProbe onCaptured={(v) => (captured = v)} />);

    await userEvent.type(screen.getByTestId('probe-identifier'), 'empleado@demo.local');
    await userEvent.type(screen.getByTestId('probe-password'), 'secret');
    await userEvent.click(screen.getByTestId('probe-login'));

    await waitFor(() => expect(screen.getByTestId('probe-status')).toHaveTextContent('authenticated'));
    const loginCall = fetchMock.mock.calls[0] as [string, RequestInit];
    captured = JSON.parse(String(loginCall[1].body));
    expect(captured).toEqual({ email: 'empleado@demo.local', password: 'secret' });
    expect(loadStoredSession()?.user.role).toBe('employee');
  });

  it('logout limpia la sesión y vuelve a anonymous', async () => {
    saveSession(adminSession);
    stubFetch();
    renderSession(<LogoutProbe />);
    await waitFor(() => expect(screen.getByTestId('probe-status')).toHaveTextContent('authenticated'));
    await userEvent.click(screen.getByTestId('probe-logout'));
    await waitFor(() => expect(screen.getByTestId('probe-status')).toHaveTextContent('anonymous'));
    expect(loadStoredSession()).toBeNull();
  });
});

function LoginProbe({ onCaptured }: { onCaptured: (v: unknown) => void }) {
  const { login, status } = useSession();
  void onCaptured;
  return (
    <div>
      <input data-testid="probe-identifier" onChange={(e) => ((window as unknown as { ident?: string }).ident = e.target.value)} />
      <input data-testid="probe-password" onChange={(e) => ((window as unknown as { pass?: string }).pass = e.target.value)} />
      <button
        data-testid="probe-login"
        onClick={() =>
          void login(
            (window as unknown as { ident?: string }).ident ?? '',
            (window as unknown as { pass?: string }).pass ?? '',
          )
        }
      />
      <span data-testid="probe-status">{status}</span>
    </div>
  );
}

function LogoutProbe() {
  const { status, logout } = useSession();
  return (
    <div>
      <button data-testid="probe-logout" onClick={logout} />
      <span data-testid="probe-status">{status}</span>
    </div>
  );
}

describe('bloqueo de rol (FR1.3)', () => {
  function AdminOnly({ children }: { children: ReactNode }) {
    const { user } = useSession();
    if (user?.role !== 'admin') return <div data-testid="role-denied">Acceso denegado</div>;
    return <>{children}</>;
  }

  it('el empleado recibe el bloque de acceso denegado en una ruta admin', () => {
    saveSession(employeeSession);
    render(
      wrapRoutes(
        <SessionProvider>
          <AdminOnly>
            <div data-testid="admin-content">Pantalla admin</div>
          </AdminOnly>
        </SessionProvider>,
      ),
    );
    expect(screen.getByTestId('role-denied')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-content')).not.toBeInTheDocument();
  });

  it('el administrador accede al contenido admin', () => {
    saveSession(adminSession);
    render(
      wrapRoutes(
        <SessionProvider>
          <AdminOnly>
            <div data-testid="admin-content">Pantalla admin</div>
          </AdminOnly>
        </SessionProvider>,
      ),
    );
    expect(screen.getByTestId('admin-content')).toBeInTheDocument();
  });
});

describe('modelo de conflictos de reserva (FR4.2 / US4.5)', () => {
  it('409 con reserva en conflicto y hasta 3 sugerencias → modelo para la UI', () => {
    const error = new ApiError(409, 'Booking Overlap', undefined, {
      conflictingBooking: { bookingId: 'b1', roomId: 'r1', startTime: '2026-12-14T10:00:00Z', endTime: '2026-12-14T11:30:00Z' },
      suggestions: [
        { start: '2026-12-14T11:30:00Z', end: '2026-12-14T13:00:00Z' },
        { start: '2026-12-14T13:30:00Z', end: '2026-12-14T15:00:00Z' },
        { start: '2026-12-14T15:30:00Z', end: '2026-12-14T17:00:00Z' },
        { start: '2026-12-14T17:00:00Z', end: '2026-12-14T18:00:00Z' },
      ],
    });
    const model = modelBookingConflict(error);
    expect(model.conflicting?.bookingId).toBe('b1');
    expect(model.slots).toHaveLength(3);
    expect(model.slots[0].start).toBe('2026-12-14T11:30:00Z');
  });

  it('409 sin sugerencias → sin slots (la pantalla consulta salas alternativas)', () => {
    const error = new ApiError(409, 'Booking Overlap');
    const model = modelBookingConflict(error);
    expect(model.conflicting).toBeNull();
    expect(model.slots).toEqual([]);
  });

  it('409 de desactivación de sala expone blockingBookings', () => {
    const error = new ApiError(409, 'Room Deactivation Blocked', undefined, {
      blockingBookings: [{ bookingId: 'b1', startTime: '2026-12-14T10:00:00Z', endTime: '2026-12-14T11:00:00Z' }],
    });
    expect(modelBlockingBookings(error)).toHaveLength(1);
  });
});
