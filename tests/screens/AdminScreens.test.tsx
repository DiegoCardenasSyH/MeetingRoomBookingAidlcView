/*
 * FR6 (gestión de salas: crear/editar/desactivar con bloqueo 409),
 * FR7 (todas las reservas: paginación, filtro por ID de empleado Q2,
 * cancelación administrativa) y FR8 (auditoría: pista paginada/filtrable).
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { screen, within, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders, jsonResponse, problemResponse, stubFetch, adminSession } from '../helpers';
import { invalidateBusinessHoursCache } from '../../src/api/config';
import { saveSession } from '../../src/session/tokens';
import { RoomAdminPage } from '../../src/screens/admin/rooms/RoomAdminPage';
import { AllBookingsPage } from '../../src/screens/admin/bookings/AllBookingsPage';
import { AuditPage } from '../../src/screens/admin/audit/AuditPage';
import {
  BUSINESS_HOURS,
  ROOM_ROBLE,
  ROOM_PINO,
  ROOMS_LIST_RESPONSE,
  FUTURE_BOOKING,
  CANCELLED_BOOKING,
  BOOKINGS_LIST_RESPONSE,
} from '../fixtures';

const AUDIT_ENTRY = {
  auditId: 'a-1',
  userId: 'emp-001',
  action: 'BookingCreated',
  roomId: ROOM_ROBLE.roomId,
  startTime: '2026-12-14T16:00:00Z',
  endTime: '2026-12-14T17:30:00Z',
  timestamp: '2026-12-10T09:42:00Z',
  idempotencyKey: 'key-1',
};

const AUDIT_CANCELLED = {
  auditId: 'a-2',
  userId: 'emp-001',
  action: 'BookingCancelled',
  roomId: ROOM_PINO.roomId,
  startTime: '2026-12-04T21:00:00Z',
  endTime: '2026-12-04T22:00:00Z',
  timestamp: '2026-12-03T14:20:00Z',
  cancelledBy: 'admin-001',
  reason: 'Mantenimiento de proyector',
};

beforeEach(() => {
  invalidateBusinessHoursCache();
  saveSession(adminSession);
});

describe('RoomAdminPage (FR6)', () => {
  it('FR6.1 — crea una sala con POST y muestra confirmación', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      jsonResponse(201, { ...ROOM_ROBLE, roomId: 'nueva-1', name: 'Sala Fresno' }),
      jsonResponse(200, { rooms: [ROOM_ROBLE, ROOM_PINO, { ...ROOM_ROBLE, roomId: 'nueva-1', name: 'Sala Fresno' }], page: 1, pageSize: 100, total: 3 }),
    );
    renderWithProviders(<RoomAdminPage />, { route: '/admin/rooms' });

    await userEvent.click(await screen.findByTestId('admin-rooms-new'));
    await userEvent.type(screen.getByTestId('room-modal-name'), 'Sala Fresno');
    await userEvent.type(screen.getByTestId('room-modal-capacity'), '10');
    await userEvent.type(screen.getByTestId('room-modal-location'), 'Piso 1 · Recepción');
    await userEvent.click(screen.getByTestId('room-modal-save'));

    expect(await screen.findByTestId('admin-rooms-toast')).toBeInTheDocument();
    const postCall = fetchMock.mock.calls[2] as [string, RequestInit];
    expect(postCall[0]).toBe('/api/rooms');
    expect(JSON.parse(String(postCall[1].body))).toEqual({
      name: 'Sala Fresno',
      capacity: 10,
      location: 'Piso 1 · Recepción',
    });
  });

  it('FR6.1 — nombre duplicado (409) muestra el error en línea del modal', async () => {
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      problemResponse(409, { title: 'Conflict', detail: 'Room name already exists' }),
    );
    renderWithProviders(<RoomAdminPage />, { route: '/admin/rooms' });

    await userEvent.click(await screen.findByTestId('admin-rooms-new'));
    await userEvent.type(screen.getByTestId('room-modal-name'), 'Sala Roble');
    await userEvent.type(screen.getByTestId('room-modal-capacity'), '8');
    await userEvent.type(screen.getByTestId('room-modal-location'), 'Piso 3 · Ala Norte');
    await userEvent.click(screen.getByTestId('room-modal-save'));

    expect(await screen.findByText('Ya existe una sala con este nombre. Elige uno diferente.')).toBeInTheDocument();
  });

  it('FR6.2 — desactivar con reservas sin terminar (409) lista los bloqueos y oculta la confirmación', async () => {
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      problemResponse(409, {
        title: 'Room Deactivation Blocked',
        detail: 'La sala tiene reservas que aún no han terminado.',
        blockingBookings: [
          { bookingId: 'b1', startTime: '2026-12-14T16:00:00Z', endTime: '2026-12-14T17:30:00Z' },
          { bookingId: 'b2', startTime: '2026-12-15T20:00:00Z', endTime: '2026-12-15T21:00:00Z' },
        ],
      }),
    );
    renderWithProviders(<RoomAdminPage />, { route: '/admin/rooms' });

    await userEvent.click(await screen.findByTestId(`admin-room-deactivate-${ROOM_ROBLE.roomId}`));
    const dialog = await screen.findByTestId('deactivate-modal');
    expect(within(dialog).getByText(/se conservará todo el historial/)).toBeInTheDocument();

    await userEvent.click(screen.getByTestId('deactivate-modal-confirm'));

    expect(await screen.findByTestId('deactivate-blocked')).toBeInTheDocument();
    // Los bloqueos se muestran en la zona horaria corporativa (16:00Z → 10:00 local).
    expect(within(screen.getByTestId('deactivate-blocked')).getByText(/14 dic 2026 · 10:00 – 11:30/)).toBeInTheDocument();
    // La confirmación se oculta cuando hay bloqueo.
    expect(screen.queryByTestId('deactivate-modal-confirm')).not.toBeInTheDocument();
  });

  it('FR6.2 — desactivar sin reservas procede con DELETE y toast', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      jsonResponse(200, { roomId: ROOM_PINO.roomId, status: 'deactivated' }),
      jsonResponse(200, { rooms: [ROOM_ROBLE], page: 1, pageSize: 100, total: 1 }),
    );
    renderWithProviders(<RoomAdminPage />, { route: '/admin/rooms' });

    await userEvent.click(await screen.findByTestId(`admin-room-deactivate-${ROOM_PINO.roomId}`));
    await userEvent.click(screen.getByTestId('deactivate-modal-confirm'));

    expect(await screen.findByTestId('admin-rooms-toast')).toBeInTheDocument();
    const deleteCall = fetchMock.mock.calls[2] as [string, RequestInit];
    expect(deleteCall[0]).toBe(`/api/rooms/${ROOM_PINO.roomId}`);
    expect(deleteCall[1].method).toBe('DELETE');
  });
});

describe('AllBookingsPage (FR7)', () => {
  it('FR7.1/FR7.2 — listado paginado con ID de empleado por fila', async () => {
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      jsonResponse(200, BOOKINGS_LIST_RESPONSE([FUTURE_BOOKING, CANCELLED_BOOKING])),
    );
    renderWithProviders(<AllBookingsPage />, { route: '/admin/bookings' });

    expect(await screen.findByTestId(`admin-booking-row-${FUTURE_BOOKING.bookingId}`)).toBeInTheDocument();
    expect(screen.getByTestId(`admin-booking-user-${FUTURE_BOOKING.bookingId}`)).toHaveTextContent('emp-001');
    expect(screen.getByText('Mostrando 1–2 de 2 reservas · Página 1 de 1')).toBeInTheDocument();
  });

  it('FR7.2 — el filtro por empleado consulta el servidor con userId (Q2)', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      jsonResponse(200, BOOKINGS_LIST_RESPONSE([FUTURE_BOOKING])),
      jsonResponse(200, BOOKINGS_LIST_RESPONSE([])),
    );
    renderWithProviders(<AllBookingsPage />, { route: '/admin/bookings' });

    await screen.findByTestId(`admin-booking-row-${FUTURE_BOOKING.bookingId}`);
    await userEvent.type(screen.getByTestId('admin-bookings-filter'), 'emp-001');

    // Debounce de 400 ms → recarga con el filtro aplicado.
    await waitFor(
      () => {
        expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(4);
      },
      { timeout: 2000 },
    );
    const filteredCall = fetchMock.mock.calls[3] as [string];
    expect(filteredCall[0]).toContain('userId=emp-001');
    expect(await screen.findByText('Sin reservas para el empleado emp-001.')).toBeInTheDocument();
  });

  it('FR7.3 — cancelación administrativa con motivo opcional', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      jsonResponse(200, BOOKINGS_LIST_RESPONSE([FUTURE_BOOKING])),
      jsonResponse(200, { ...FUTURE_BOOKING, status: 'cancelled', cancellationReason: 'Mantenimiento' }),
      jsonResponse(200, BOOKINGS_LIST_RESPONSE([{ ...FUTURE_BOOKING, status: 'cancelled' }])),
    );
    renderWithProviders(<AllBookingsPage />, { route: '/admin/bookings' });

    await screen.findByTestId(`admin-booking-row-${FUTURE_BOOKING.bookingId}`);
    await userEvent.click(screen.getByTestId(`admin-cancel-${FUTURE_BOOKING.bookingId}`));

    const dialog = await screen.findByTestId('admin-cancel-dialog');
    expect(within(dialog).getByText('Cancelación administrativa')).toBeInTheDocument();
    await userEvent.type(screen.getByTestId('admin-cancel-reason'), 'Mantenimiento de proyector');
    await userEvent.click(screen.getByTestId('admin-cancel-confirm'));

    expect(await screen.findByTestId('admin-bookings-toast')).toBeInTheDocument();
    const deleteCall = fetchMock.mock.calls[3] as [string, RequestInit];
    expect(deleteCall[1].method).toBe('DELETE');
    expect(JSON.parse(String(deleteCall[1].body))).toEqual({ reason: 'Mantenimiento de proyector' });
  });
});

describe('AuditPage (FR8)', () => {
  it('FR8.1 — pista paginada con acción, usuario (cancelledBy) y motivo', async () => {
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      jsonResponse(200, {
        entries: [AUDIT_ENTRY, AUDIT_CANCELLED],
        pagination: { page: 1, pageSize: 50, total: 2 },
      }),
    );
    renderWithProviders(<AuditPage />, { route: '/admin/audit' });

    expect(await screen.findByTestId('audit-row-a-1')).toBeInTheDocument();
    // Creación: badge y usuario (userId).
    expect(within(screen.getByTestId('audit-row-a-1')).getByText('Creación')).toBeInTheDocument();
    expect(within(screen.getByTestId('audit-row-a-1')).getByText('emp-001')).toBeInTheDocument();
    // Cancelación: usuario = cancelledBy, motivo visible.
    expect(within(screen.getByTestId('audit-row-a-2')).getByText('admin-001')).toBeInTheDocument();
    expect(within(screen.getByTestId('audit-row-a-2')).getByText('Mantenimiento de proyector')).toBeInTheDocument();
    expect(screen.getByText('Mostrando 1–2 de 2 registros · Página 1 de 1')).toBeInTheDocument();
  });

  it('FR8.1 — filtro por acción aplica el parámetro action en la consulta', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      jsonResponse(200, { entries: [AUDIT_CANCELLED], pagination: { page: 1, pageSize: 50, total: 1 } }),
    );
    renderWithProviders(<AuditPage />, { route: '/admin/audit' });

    // El select filtra inmediatamente (sin debounce).
    await screen.findByTestId('audit-row-a-2');
    await userEvent.selectOptions(screen.getByTestId('audit-filter-action'), 'BookingCancelled');

    await waitFor(() => {
      const calls = fetchMock.mock.calls as [string][];
      expect(calls.some(([url]) => url.includes('action=BookingCancelled'))).toBe(true);
    });
  });

  it('sin registros tras filtrar muestra el estado vacío', async () => {
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      jsonResponse(200, { entries: [], pagination: { page: 1, pageSize: 50, total: 0 } }),
    );
    renderWithProviders(<AuditPage />, { route: '/admin/audit' });

    expect(await screen.findByTestId('audit-empty')).toBeInTheDocument();
  });
});
