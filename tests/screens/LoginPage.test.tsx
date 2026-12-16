/*
 * FR1 — Autenticación y sesión (pantalla de inicio de sesión).
 * Ruta feliz de login (email o ID), credenciales incorrectas (401 → alerta
 * del diseño) y estado "Sesión expirada" con "Volver a ingresar" (Q3).
 */
import { describe, expect, it } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp, jsonResponse, problemResponse, stubFetch, employeeSession, adminSession } from '../helpers';
import { clearStoredSession } from '../../src/session/tokens';
import { BUSINESS_HOURS } from '../fixtures';

describe('LoginPage (FR1)', () => {
  it('FR1.1/FR1.3 — login con email guarda la sesión y dirige a la pantalla de empleado', async () => {
    clearStoredSession();
    const fetchMock = stubFetch(
      jsonResponse(200, employeeSession),
      jsonResponse(200, BUSINESS_HOURS),
    );
    renderApp('/login');

    await userEvent.type(await screen.findByTestId('login-identifier'), 'empleado@demo.local');
    await userEvent.type(screen.getByTestId('login-password'), 'Empleado1234!');
    await userEvent.click(screen.getByTestId('login-submit'));

    const loginCall = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(loginCall[0]).toContain('/api/auth/login');
    expect(JSON.parse(String(loginCall[1].body))).toEqual({
      email: 'empleado@demo.local',
      password: 'Empleado1234!',
    });
    expect(await screen.findByRole('heading', { name: 'Buscar disponibilidad' })).toBeInTheDocument();
  });

  it('FR1.3 — login de administrador dirige a la pantalla de administración', async () => {
    clearStoredSession();
    stubFetch(
      jsonResponse(200, adminSession),
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, { rooms: [], page: 1, pageSize: 20, total: 0 }),
    );
    renderApp('/login');

    await userEvent.type(await screen.findByTestId('login-identifier'), 'admin@demo.local');
    await userEvent.type(screen.getByTestId('login-password'), 'Admin1234!');
    await userEvent.click(screen.getByTestId('login-submit'));

    expect(await screen.findByRole('heading', { name: 'Gestión de salas' })).toBeInTheDocument();
    expect(screen.getByTestId('nav-admin')).toBeInTheDocument();
  });

  it('FR1.1 — credenciales incorrectas (401) muestran la alerta del diseño', async () => {
    clearStoredSession();
    stubFetch(problemResponse(401, { title: 'Unauthorized', detail: 'Authentication failed' }));
    renderApp('/login');

    await userEvent.type(await screen.findByTestId('login-identifier'), 'empleado@demo.local');
    await userEvent.type(screen.getByTestId('login-password'), 'mala-clave');
    await userEvent.click(screen.getByTestId('login-submit'));

    expect(await screen.findByTestId('login-invalid')).toBeInTheDocument();
    expect(screen.getByText(/El correo, ID de empleado o la contraseña son incorrectos/)).toBeInTheDocument();
  });

  it('FR1.2/Q3 — sesión expirada muestra el aviso y "Volver a ingresar" restablece el formulario', async () => {
    // El arranque renueva; con refresh consumido responde 401 → estado expired.
    clearStoredSession();
    const crafted: typeof employeeSession = {
      accessToken: `eyJhbGciOiJIUzI1NiJ9.${btoa('{"exp":9999999999}')}.x`,
      refreshToken: 'rt-consumido',
      user: employeeSession.user,
    };
    stubFetch(problemResponse(401, { title: 'Unauthorized', detail: 'Authentication failed' }));
    renderApp('/login', crafted);

    const alert = await screen.findByTestId('session-expired');
    expect(alert).toBeInTheDocument();
    expect(screen.getByText('Tu sesión ha expirado')).toBeInTheDocument();

    await userEvent.click(screen.getByTestId('login-again'));
    await waitFor(() => expect(screen.queryByTestId('session-expired')).not.toBeInTheDocument());
    expect(screen.getByTestId('login-submit')).toBeInTheDocument();
  });
});
