/*
 * Pruebas del cliente API (Step 4, test-after): ruta feliz, mapeo RFC 7807,
 * renovación silenciosa ante 401 con reintento, fallo definitivo de la
 * renovación, sin reintentos ante 5xx y error de red.
 */
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import {
  request,
  onSessionExpired,
  API_BASE,
} from '../../src/api/client';
import { ApiError, isApiError } from '../../src/api/errorTypes';
import { saveSession, clearStoredSession } from '../../src/session/tokens';
import { jsonResponse, problemResponse, stubFetch, adminSession } from '../helpers';

describe('cliente API — request()', () => {
  beforeEach(() => {
    saveSession(adminSession);
  });

  afterEach(() => {
    onSessionExpired(null);
    clearStoredSession();
  });

  it('ruta feliz: GET con base /api y cabecera Bearer', async () => {
    const fetchMock = stubFetch(jsonResponse(200, { ok: true }));
    const result = await request<{ ok: boolean }>('GET', '/rooms', { query: { page: 1 } });

    expect(result).toEqual({ ok: true });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE}/rooms?page=1`);
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${adminSession.accessToken}`);
  });

  it('mapea problem+json a ApiError con las extensiones del contrato', async () => {
    stubFetch(
      problemResponse(409, {
        title: 'Booking Overlap',
        detail: 'La sala ya tiene una reserva que se solapa.',
        conflictingBooking: { bookingId: 'b1', roomId: 'r1', startTime: '2026-12-14T10:00:00Z', endTime: '2026-12-14T11:30:00Z' },
        suggestions: [{ start: '2026-12-14T11:30:00Z', end: '2026-12-14T13:00:00Z' }],
      }),
    );
    const error = await request('POST', '/bookings', { body: {} }).catch((e) => e);

    expect(isApiError(error)).toBe(true);
    const apiError = error as ApiError;
    expect(apiError.status).toBe(409);
    expect(apiError.title).toBe('Booking Overlap');
    expect(apiError.extensions.conflictingBooking?.bookingId).toBe('b1');
    expect(apiError.extensions.suggestions).toHaveLength(1);
  });

  it('expone errors[] de validación (400) en el mensaje de usuario', async () => {
    stubFetch(
      problemResponse(400, {
        title: 'Bad Request',
        detail: 'Datos inválidos',
        errors: ['name: requerido', 'capacity: debe ser ≥ 1'],
      }),
    );
    const error = (await request('POST', '/rooms', { body: {} }).catch((e) => e)) as ApiError;

    expect(error.status).toBe(400);
    expect(error.userMessage).toBe('name: requerido · capacity: debe ser ≥ 1');
  });

  it('ante 401 renueva el token en silencio y reintenta la petición una vez', async () => {
    const fetchMock = stubFetch(
      jsonResponse(401, { title: 'Unauthorized', status: 401 }, 'application/problem+json'),
      jsonResponse(200, { accessToken: 'at-nuevo', refreshToken: 'rt-nuevo', user: adminSession.user }),
      jsonResponse(200, { rooms: [], page: 1, pageSize: 20, total: 0 }),
    );
    const result = await request<{ rooms: unknown[] }>('GET', '/rooms');

    expect(result.rooms).toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    const refreshCall = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(refreshCall[0]).toBe(`${API_BASE}/auth/refresh`);
    expect(JSON.parse(String(refreshCall[1].body))).toEqual({ refreshToken: adminSession.refreshToken });
    const retryCall = fetchMock.mock.calls[2] as [string, RequestInit];
    expect((retryCall[1].headers as Record<string, string>).Authorization).toBe('Bearer at-nuevo');
  });

  it('si la renovación falla definitivamente notifica "sesión expirada" y no reintenta', async () => {
    const expired = vi.fn();
    onSessionExpired(expired);
    const fetchMock = stubFetch(
      jsonResponse(401, { title: 'Unauthorized', status: 401 }, 'application/problem+json'),
      jsonResponse(401, { title: 'Unauthorized', status: 401 }, 'application/problem+json'),
    );

    await expect(request('GET', '/rooms')).rejects.toThrowError();
    expect(expired).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('no reintenta escrituras ante 500 (sin reintentos automáticos)', async () => {
    const fetchMock = stubFetch(
      jsonResponse(503, { title: 'Service Unavailable', status: 503 }, 'application/problem+json'),
    );
    const error = (await request('POST', '/bookings', { body: { roomId: 'r1' } }).catch((e) => e)) as ApiError;

    expect(error.status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fallos de red producen ApiError con mensaje amable', async () => {
    stubFetch(new TypeError('Failed to fetch'));
    const error = (await request('GET', '/rooms').catch((e) => e)) as ApiError;

    expect(error.status).toBe(0);
    expect(error.title).toBe('Error de conexión');
    expect(error.userMessage).not.toContain('Failed to fetch');
  });

  it('genera Idempotency-Key única en POST /bookings', async () => {
    const fetchMock = stubFetch(jsonResponse(201, { bookingId: 'b1' }));
    await request('POST', '/bookings', { body: { roomId: 'r1' } });

    const first = (fetchMock.mock.calls[0] as [string, RequestInit])[1].headers as Record<string, string>;
    expect(first['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/i);
  });

  it('respetado un 204: la respuesta es undefined sin intentar parsear JSON', async () => {
    stubFetch(new Response(null, { status: 204 }));
    const result = await request<void>('DELETE', '/config/business-hours/holidays', { query: { date: '2026-12-25' } });
    expect(result).toBeUndefined();
  });
});
