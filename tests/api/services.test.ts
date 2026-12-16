/*
 * Pruebas de la capa de servicios por recurso (Step 6, test-after):
 * contrato feliz de rooms/bookings/config/audit con fetch simulado,
 * parámetros de paginación/filtros y mapeo de errores por recurso.
 */
import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { authApi } from '../../src/api/auth';
import { roomsApi } from '../../src/api/rooms';
import { availabilityApi } from '../../src/api/availability';
import { bookingsApi } from '../../src/api/bookings';
import { configApi, getBusinessHoursCached } from '../../src/api/config';
import { auditApi } from '../../src/api/audit';
import { saveSession, clearStoredSession } from '../../src/session/tokens';
import { jsonResponse, problemResponse, stubFetch, adminSession, employeeSession } from '../helpers';
import { API_BASE } from '../../src/api/client';

const ROOM = {
  roomId: '11111111-1111-4111-8111-111111111111',
  name: 'Sala Roble',
  capacity: 8,
  location: 'Piso 3 · Ala Norte',
  status: 'active',
};

const BOOKING = {
  bookingId: 'b-1',
  roomId: ROOM.roomId,
  userId: 'emp-001',
  startTime: '2026-12-14T10:00:00Z',
  endTime: '2026-12-14T11:30:00Z',
  status: 'confirmed',
  idempotencyKey: 'key-1',
  cancellationReason: null,
  createdAt: '2026-12-10T09:42:00Z',
};

describe('authApi', () => {
  beforeEach(() => saveSession(adminSession));
  afterEach(() => clearStoredSession());

  it('login envía el identificador recibido a POST /auth/login', async () => {
    const fetchMock = stubFetch(jsonResponse(200, { accessToken: 'a', refreshToken: 'r', user: adminSession.user }));
    const session = await authApi.login({ employeeId: 'admin-001', password: 'secret' });

    expect(session.user.role).toBe('admin');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE}/auth/login`);
    expect((init.headers as Record<string, string>).Authorization).toBeUndefined();
    expect(JSON.parse(String(init.body))).toEqual({ employeeId: 'admin-001', password: 'secret' });
  });

  it('refresh devuelve el par rotado', async () => {
    stubFetch(jsonResponse(200, { accessToken: 'a2', refreshToken: 'r2', user: adminSession.user }));
    const session = await authApi.refresh('r1');
    expect(session.refreshToken).toBe('r2');
  });

  it('login con credenciales inválidas lanza 401 problem+json', async () => {
    stubFetch(problemResponse(401, { title: 'Unauthorized', detail: 'Authentication failed' }));
    await expect(authApi.login({ email: 'x@demo.local', password: 'bad' })).rejects.toMatchObject({
      status: 401,
    });
  });
});

describe('roomsApi', () => {
  beforeEach(() => saveSession(adminSession));
  afterEach(() => clearStoredSession());

  it('list usa query page/pageSize y el envelope { rooms, page, pageSize, total }', async () => {
    const fetchMock = stubFetch(jsonResponse(200, { rooms: [ROOM], page: 2, pageSize: 10, total: 11 }));
    const res = await roomsApi.list({ page: 2, pageSize: 10 });

    expect(res.rooms).toHaveLength(1);
    expect(res.total).toBe(11);
    expect((fetchMock.mock.calls[0] as [string])[0]).toBe(`${API_BASE}/rooms?page=2&pageSize=10`);
  });

  it('create envía el payload y devuelve la sala 201', async () => {
    const fetchMock = stubFetch(jsonResponse(201, ROOM));
    const room = await roomsApi.create({ name: 'Sala Roble', capacity: 8, location: 'Piso 3 · Ala Norte' });

    expect(room.roomId).toBe(ROOM.roomId);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({ name: 'Sala Roble', capacity: 8, location: 'Piso 3 · Ala Norte' });
  });

  it('create con nombre duplicado lanza 409 (FR6.1)', async () => {
    stubFetch(problemResponse(409, { title: 'Conflict', detail: 'Room name already exists' }));
    await expect(roomsApi.create({ name: 'Sala Roble', capacity: 8, location: 'x' })).rejects.toMatchObject({ status: 409 });
  });

  it('update parcial hace PUT y deactivate hace DELETE (soft delete)', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, { ...ROOM, capacity: 12 }),
      jsonResponse(200, { roomId: ROOM.roomId, status: 'deactivated' }),
    );
    const updated = await roomsApi.update(ROOM.roomId, { capacity: 12 });
    const deactivated = await roomsApi.deactivate(ROOM.roomId);

    expect(updated.capacity).toBe(12);
    expect(deactivated.status).toBe('deactivated');
    const [putUrl, putInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(putUrl).toBe(`${API_BASE}/rooms/${ROOM.roomId}`);
    expect(putInit.method).toBe('PUT');
    const [deleteUrl, deleteInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(deleteUrl).toBe(`${API_BASE}/rooms/${ROOM.roomId}`);
    expect(deleteInit.method).toBe('DELETE');
  });

  it('deactivate con reservas sin terminar lanza 409 con blockingBookings (FR6.2)', async () => {
    stubFetch(
      problemResponse(409, {
        title: 'Room Deactivation Blocked',
        detail: 'La sala tiene reservas que aún no han terminado.',
        blockingBookings: [{ bookingId: 'b1', startTime: '2026-12-14T10:00:00Z', endTime: '2026-12-14T11:00:00Z' }],
      }),
    );
    const error = await roomsApi.deactivate(ROOM.roomId).catch((e) => e);
    expect(error.status).toBe(409);
    expect(error.extensions.blockingBookings).toHaveLength(1);
  });
});

describe('availabilityApi', () => {
  beforeEach(() => saveSession(adminSession));
  afterEach(() => clearStoredSession());

  it('consulta por rango UTC y devuelve una entrada por sala', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, [{ roomId: ROOM.roomId, available: true, room: ROOM }]),
    );
    const entries = await availabilityApi.query({ start: '2026-12-14T10:00:00Z', end: '2026-12-14T11:30:00Z' });

    expect(entries).toHaveLength(1);
    expect(entries[0].available).toBe(true);
    expect((fetchMock.mock.calls[0] as [string])[0]).toBe(
      `${API_BASE}/rooms/availability?start=2026-12-14T10%3A00%3A00Z&end=2026-12-14T11%3A30%3A00Z`,
    );
  });

  it('rango íntegramente no laborable: la API responde 400 Outside Hours (FR3.2)', async () => {
    stubFetch(problemResponse(400, { title: 'Outside Hours', detail: 'El rango está fuera del horario laboral.' }));
    await expect(
      availabilityApi.query({ start: '2026-12-20T19:00:00Z', end: '2026-12-20T20:00:00Z' }),
    ).rejects.toMatchObject({ status: 400, title: 'Outside Hours' });
  });
});

describe('bookingsApi', () => {
  beforeEach(() => saveSession(adminSession));
  afterEach(() => clearStoredSession());

  it('create envía el payload con la Idempotency-Key generada', async () => {
    const fetchMock = stubFetch(jsonResponse(201, BOOKING));
    const booking = await bookingsApi.create({
      roomId: ROOM.roomId,
      startTime: BOOKING.startTime,
      endTime: BOOKING.endTime,
    });

    expect(booking.bookingId).toBe('b-1');
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBeTruthy();
    expect(JSON.parse(String(init.body))).toEqual({
      roomId: ROOM.roomId,
      startTime: BOOKING.startTime,
      endTime: BOOKING.endTime,
    });
  });

  it('list soporta filtro userId (solo admin) y paginación', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, { bookings: [BOOKING], pagination: { page: 1, pageSize: 20, total: 1 } }),
    );
    const res = await bookingsApi.list({ userId: 'emp-001', page: 1, pageSize: 20 });

    expect(res.pagination.total).toBe(1);
    expect((fetchMock.mock.calls[0] as [string])[0]).toBe(`${API_BASE}/bookings?userId=emp-001&page=1&pageSize=20`);
  });

  it('cancel con motivo envía DELETE con { reason } y devuelve la reserva cancelada', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, { ...BOOKING, status: 'cancelled', cancellationReason: 'Mantenimiento' }),
    );
    const cancelled = await bookingsApi.cancel('b-1', 'Mantenimiento');

    expect(cancelled.status).toBe('cancelled');
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe(`${API_BASE}/bookings/b-1`);
    expect(init.method).toBe('DELETE');
    expect(JSON.parse(String(init.body))).toEqual({ reason: 'Mantenimiento' });
  });

  it('cancel sin motivo envía DELETE sin cuerpo (no-op idempotente, FR5.2)', async () => {
    const fetchMock = stubFetch(jsonResponse(200, BOOKING));
    await bookingsApi.cancel('b-1');
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(init.body).toBeUndefined();
  });

  it('409 Booking Overlap expone conflicto y sugerencias', async () => {
    stubFetch(
      problemResponse(409, {
        title: 'Booking Overlap',
        detail: 'Solapamiento con otra reserva.',
        conflictingBooking: { bookingId: 'b0', roomId: ROOM.roomId, startTime: BOOKING.startTime, endTime: BOOKING.endTime },
        suggestions: [{ start: '2026-12-14T11:30:00Z', end: '2026-12-14T13:00:00Z' }],
      }),
    );
    const error = await bookingsApi
      .create({ roomId: ROOM.roomId, startTime: BOOKING.startTime, endTime: BOOKING.endTime })
      .catch((e) => e);
    expect(error.status).toBe(409);
    expect(error.extensions.suggestions).toHaveLength(1);
  });
});

describe('configApi', () => {
  beforeEach(() => saveSession(adminSession));
  afterEach(() => clearStoredSession());

  it('horario laboral: GET y PUT con el cuerpo del contrato', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, { days: ['monday'], startTime: '08:00', endTime: '18:00', timezone: 'America/Mexico_City' }),
      jsonResponse(200, { days: ['monday', 'tuesday'], startTime: '09:00', endTime: '17:00', timezone: 'UTC' }),
    );
    const current = await configApi.getBusinessHours();
    const updated = await configApi.updateBusinessHours({
      days: ['monday', 'tuesday'],
      startTime: '09:00',
      endTime: '17:00',
      timezone: 'UTC',
    });

    expect(current.timezone).toBe('America/Mexico_City');
    expect(updated.days).toEqual(['monday', 'tuesday']);
    const [getUrl] = fetchMock.mock.calls[0] as [string];
    expect(getUrl).toBe(`${API_BASE}/config/business-hours`);
    const [, putInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(String(putInit.body))).toEqual({
      days: ['monday', 'tuesday'],
      startTime: '09:00',
      endTime: '17:00',
      timezone: 'UTC',
    });
  });

  it('festivos: alta (upsert), renombrar con ?date= y eliminar (204)', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, { holidays: [{ date: '2026-12-25', name: 'Navidad' }] }),
      jsonResponse(201, { date: '2026-01-01', name: 'Año Nuevo' }),
      jsonResponse(200, { date: '2026-12-25', name: 'Navidad (cambiada)' }),
      new Response(null, { status: 204 }),
    );
    const list = await configApi.listHolidays();
    const created = await configApi.upsertHoliday({ date: '2026-01-01', name: 'Año Nuevo' });
    const renamed = await configApi.renameHoliday('2026-12-25', 'Navidad (cambiada)');
    await configApi.deleteHoliday('2026-12-25');

    expect(list.holidays).toHaveLength(1);
    expect(created.name).toBe('Año Nuevo');
    expect(renamed.name).toContain('cambiada');
    const [putUrl] = fetchMock.mock.calls[2] as [string];
    expect(putUrl).toBe(`${API_BASE}/config/business-hours/holidays?date=2026-12-25`);
    const [deleteUrl, deleteInit] = fetchMock.mock.calls[3] as [string, RequestInit];
    expect(deleteUrl).toBe(`${API_BASE}/config/business-hours/holidays?date=2026-12-25`);
    expect(deleteInit.method).toBe('DELETE');
  });

  it('límite de tasa: GET y PUT', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, { requestsPerMinute: 10, windowSeconds: 60 }),
      jsonResponse(200, { requestsPerMinute: 20, windowSeconds: 60 }),
    );
    const current = await configApi.getRateLimit();
    const updated = await configApi.updateRateLimit({ requestsPerMinute: 20, windowSeconds: 60 });

    expect(current.requestsPerMinute).toBe(10);
    expect(updated.requestsPerMinute).toBe(20);
    const [, putInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(JSON.parse(String(putInit.body))).toEqual({ requestsPerMinute: 20, windowSeconds: 60 });
  });

  it('actualización de horario con error de validación expone errors[]', async () => {
    stubFetch(
      problemResponse(400, {
        title: 'Bad Request',
        detail: 'Configuración inválida',
        errors: ['endTime: debe ser posterior a startTime'],
      }),
    );
    const error = await configApi
      .updateBusinessHours({ days: ['monday'], startTime: '18:00', endTime: '08:00', timezone: 'UTC' })
      .catch((e) => e);
    expect(error.status).toBe(400);
    expect(error.extensions.errors[0]).toContain('endTime');
  });

  it('getBusinessHoursCached sirve la segunda lectura desde la caché', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, { days: ['monday'], startTime: '08:00', endTime: '18:00', timezone: 'America/Mexico_City' }),
    );
    const first = await getBusinessHoursCached();
    const second = await getBusinessHoursCached();
    expect(first.timezone).toBe('America/Mexico_City');
    expect(second.timezone).toBe('America/Mexico_City');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('auditApi', () => {
  beforeEach(() => saveSession(adminSession));
  afterEach(() => clearStoredSession());

  it('list aplica filtros action/userId y paginación', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, {
        entries: [
          {
            auditId: 'a1',
            userId: 'emp-001',
            action: 'BookingCreated',
            roomId: ROOM.roomId,
            startTime: BOOKING.startTime,
            endTime: BOOKING.endTime,
            timestamp: '2026-12-10T09:42:00Z',
            idempotencyKey: 'key-1',
          },
        ],
        pagination: { page: 1, pageSize: 50, total: 1 },
      }),
    );
    const res = await auditApi.list({ action: 'BookingCreated', userId: 'emp-001', page: 1, pageSize: 50 });

    expect(res.entries[0].action).toBe('BookingCreated');
    expect((fetchMock.mock.calls[0] as [string])[0]).toBe(
      `${API_BASE}/audit?action=BookingCreated&userId=emp-001&page=1&pageSize=50`,
    );
  });

  it('resultados vacíos responden 200 con entries: []', async () => {
    stubFetch(jsonResponse(200, { entries: [], pagination: { page: 1, pageSize: 50, total: 0 } }));
    const res = await auditApi.list({ action: 'BookingCancelled' });
    expect(res.entries).toEqual([]);
  });

  it('un empleado recibe 403 antes de validar la query (FR8.1)', async () => {
    saveSession(employeeSession);
    stubFetch(problemResponse(403, { title: 'Forbidden', detail: 'Forbidden — Insufficient permissions' }));
    await expect(auditApi.list({})).rejects.toMatchObject({ status: 403 });
  });
});
