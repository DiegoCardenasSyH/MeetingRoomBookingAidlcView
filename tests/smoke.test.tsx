/*
 * Prueba de humo del runner (Step 2): la app arranca, el router resuelve y
 * sin sesión se muestra la pantalla de inicio de sesión.
 */
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { screen } from '@testing-library/react';
import { renderApp } from './helpers';
import { jsonResponse } from './helpers';

describe('smoke del runner de pruebas', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve(jsonResponse(401, { title: 'Unauthorized', status: 401 }, 'application/problem+json'))),
    );
  });

  it('renderiza la pantalla de inicio de sesión sin sesión previa', async () => {
    renderApp('/');
    expect(await screen.findByTestId('login-submit')).toBeInTheDocument();
    expect(screen.getByText('Reserva de Salas')).toBeInTheDocument();
  });
});
