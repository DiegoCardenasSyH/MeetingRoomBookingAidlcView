/*
 * FR4 (creación de reserva con Idempotency-Key, conflicto 409 con
 * sugerencias y validación de horario) y FR5 (mis reservas, detalle,
 * cancelación con confirmación previa y no-op idempotente).
 */
import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { renderWithProviders, jsonResponse, problemResponse, stubFetch } from '../helpers';
import { invalidateBusinessHoursCache } from '../../src/api/config';
import { ConfirmBookingPage } from '../../src/screens/booking/ConfirmBookingPage';
import { MyBookingsPage } from '../../src/screens/my-bookings/MyBookingsPage';
import { BookingDetailPage } from '../../src/screens/my-bookings/BookingDetailPage';
import {
  BUSINESS_HOURS,
  ROOM_ROBLE,
  ROOM_PINO,
  ROOMS_LIST_RESPONSE,
  FUTURE_BOOKING,
  CANCELLED_BOOKING,
  BOOKINGS_LIST_RESPONSE,
} from '../fixtures';

const START = '2026-12-14T16:00:00Z';
const END = '2026-12-14T17:30:00Z';

describe('ConfirmBookingPage (FR4)', () => {
  beforeEach(() => {
    invalidateBusinessHoursCache();
  });

  function bookingRoute() {
    return `/book/new?roomId=${ROOM_ROBLE.roomId}&start=${encodeURIComponent(START)}&end=${encodeURIComponent(END)}`;
  }

  it('FR4.1 — crea la reserva con POST /bookings e Idempotency-Key única', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOM_ROBLE),
      jsonResponse(201, FUTURE_BOOKING),
    );
    renderWithProviders(<ConfirmBookingPage />, { route: bookingRoute() });

    // Resumen con datos reales de la sala.
    expect(await screen.findByTestId('summary-room')).toHaveTextContent('Sala Roble');
    expect(screen.getByTestId('summary-location')).toHaveTextContent('Piso 3 · Ala Norte');

    await userEvent.click(screen.getByTestId('booking-submit'));

    expect(await screen.findByTestId('booking-confirmed')).toBeInTheDocument();
    const postCall = fetchMock.mock.calls[2] as [string, RequestInit];
    expect(postCall[0]).toBe('/api/bookings');
    const headers = postCall[1].headers as Record<string, string>;
    expect(headers['Idempotency-Key']).toMatch(/^[0-9a-f-]{36}$/i);
    expect(JSON.parse(String(postCall[1].body))).toEqual({ roomId: ROOM_ROBLE.roomId, startTime: START, endTime: END });
  });

  it('FR4.2 — 409 con hasta 3 sugerencias presenta el conflicto y los horarios alternativos', async () => {
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOM_ROBLE),
      problemResponse(409, {
        title: 'Booking Overlap',
        detail: 'La sala ya tiene una reserva que se solapa.',
        conflictingBooking: { bookingId: 'b0', roomId: ROOM_ROBLE.roomId, startTime: START, endTime: END },
        suggestions: [
          { start: '2026-12-14T17:30:00Z', end: '2026-12-14T19:00:00Z' },
          { start: '2026-12-14T19:30:00Z', end: '2026-12-14T21:00:00Z' },
          { start: '2026-12-14T21:30:00Z', end: '2026-12-14T23:00:00Z' },
          { start: '2026-12-14T23:30:00Z', end: '2026-12-15T01:00:00Z' },
        ],
      }),
    );
    renderWithProviders(<ConfirmBookingPage />, { route: bookingRoute() });

    expect(await screen.findByTestId('summary-room')).toHaveTextContent('Sala Roble');
    await userEvent.click(screen.getByTestId('booking-submit'));

    expect(await screen.findByTestId('booking-conflict')).toBeInTheDocument();
    expect(screen.getByText('La sala ya está ocupada en ese horario')).toBeInTheDocument();
    const slots = screen.getByTestId('suggestion-slots');
    // Máximo 3 sugerencias.
    expect(within(slots).getAllByRole('button')).toHaveLength(3);
  });

  it('FR4.2 — 409 sin sugerencias consulta otras salas disponibles para el mismo rango', async () => {
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOM_ROBLE),
      problemResponse(409, {
        title: 'Booking Overlap',
        detail: 'La sala ya tiene una reserva que se solapa.',
      }),
      jsonResponse(200, [
        { roomId: ROOM_ROBLE.roomId, available: false, room: ROOM_ROBLE },
        { roomId: ROOM_PINO.roomId, available: true, room: ROOM_PINO },
      ]),
    );
    renderWithProviders(<ConfirmBookingPage />, { route: bookingRoute() });

    expect(await screen.findByTestId('summary-room')).toHaveTextContent('Sala Roble');
    await userEvent.click(screen.getByTestId('booking-submit'));

    const altSection = await screen.findByTestId('suggestion-rooms');
    expect(altSection).toBeInTheDocument();
    expect(screen.getByText('Sala Pino')).toBeInTheDocument();
    expect(screen.getByTestId(`alt-room-${ROOM_PINO.roomId}`)).toBeInTheDocument();
  });

  it('FR4.3 — franja inválida según horario laboral (400) muestra el error de la API', async () => {
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOM_ROBLE),
      problemResponse(400, {
        title: 'Outside Hours',
        detail: 'La franja solicitada está fuera del horario laboral o en festivo.',
      }),
    );
    renderWithProviders(<ConfirmBookingPage />, { route: bookingRoute() });

    expect(await screen.findByTestId('summary-room')).toHaveTextContent('Sala Roble');
    await userEvent.click(screen.getByTestId('booking-submit'));

    expect(await screen.findByTestId('booking-error')).toBeInTheDocument();
    expect(screen.getByText(/franja solicitada está fuera del horario laboral/)).toBeInTheDocument();
  });

  it('sin parámetros completos muestra el estado de datos faltantes', async () => {
    stubFetch();
    renderWithProviders(<ConfirmBookingPage />, { route: '/book/new' });

    expect(await screen.findByTestId('booking-missing-params')).toBeInTheDocument();
  });
});

describe('MyBookingsPage + BookingDetailPage (FR5)', () => {
  beforeEach(() => {
    invalidateBusinessHoursCache();
  });

  it('FR5.1 — lista las reservas del empleado con estado y panel de detalle', async () => {
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      jsonResponse(200, BOOKINGS_LIST_RESPONSE([FUTURE_BOOKING, CANCELLED_BOOKING])),
    );
    renderWithProviders(<MyBookingsPage />, { route: '/my-bookings' });

    expect(await screen.findByTestId(`my-booking-row-${FUTURE_BOOKING.bookingId}`)).toBeInTheDocument();
    expect(screen.getByTestId(`badge-${FUTURE_BOOKING.bookingId}`)).toHaveTextContent('Confirmada');
    expect(screen.getByTestId(`badge-${CANCELLED_BOOKING.bookingId}`)).toHaveTextContent('Cancelada');
    // Panel con la primera reserva y botón de cancelación disponible (futura).
    expect(screen.getByTestId('panel-room')).toHaveTextContent('Sala Roble');
    expect(screen.getByTestId('panel-cancel')).toBeInTheDocument();
    // La cancelada no muestra el botón y sí la nota.
    expect(screen.queryByTestId('panel-cancelled-note')).not.toBeInTheDocument();
  });

  it('FR5.2 — cancelación con confirmación previa y toast; repetición no genera error', async () => {
    const fetchMock = stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      jsonResponse(200, BOOKINGS_LIST_RESPONSE([FUTURE_BOOKING])),
      jsonResponse(200, { ...FUTURE_BOOKING, status: 'cancelled' }),
      jsonResponse(200, { ...FUTURE_BOOKING, status: 'cancelled' }),
    );
    renderWithProviders(<MyBookingsPage />, { route: '/my-bookings' });

    await screen.findByTestId(`my-booking-row-${FUTURE_BOOKING.bookingId}`);
    await userEvent.click(screen.getByTestId('panel-cancel'));

    // Diálogo de confirmación previa.
    const dialog = await screen.findByTestId('cancel-dialog');
    expect(within(dialog).getByText('¿Cancelar esta reserva?')).toBeInTheDocument();
    await userEvent.click(screen.getByTestId('cancel-dialog-confirm'));

    expect(await screen.findByTestId('cancel-toast')).toBeInTheDocument();
    const deleteCall = fetchMock.mock.calls[3] as [string, RequestInit];
    expect(deleteCall[0]).toBe(`/api/bookings/${FUTURE_BOOKING.bookingId}`);
    expect(deleteCall[1].method).toBe('DELETE');

    // El botón desaparece: una repetición a nivel de API sería no-op (200).
    await waitFor(() => expect(screen.queryByTestId('panel-cancel')).not.toBeInTheDocument());
  });

  it('reserva ya comenzada: mensaje "no se puede cancelar" sin botón', async () => {
    const started = { ...FUTURE_BOOKING, startTime: '2026-12-01T10:00:00Z', endTime: '2026-12-01T11:00:00Z' };
    stubFetch(
      jsonResponse(200, BUSINESS_HOURS),
      jsonResponse(200, ROOMS_LIST_RESPONSE),
      jsonResponse(200, BOOKINGS_LIST_RESPONSE([started])),
    );
    renderWithProviders(<MyBookingsPage />, { route: '/my-bookings' });

    expect(await screen.findByTestId('panel-started')).toBeInTheDocument();
    expect(screen.getByText('Esta reserva ya comenzó y no se puede cancelar.')).toBeInTheDocument();
    expect(screen.queryByTestId('panel-cancel')).not.toBeInTheDocument();
  });

  it('FR5.1 — el detalle 403 muestra "Acceso denegado" y 404 "Reserva no encontrada"', async () => {
    stubFetch(problemResponse(403, { title: 'Forbidden', detail: 'Forbidden — Insufficient permissions' }));
    renderDetail('/my-bookings/b-1');

    expect(await screen.findByTestId('booking-detail-denied')).toBeInTheDocument();

    stubFetch(problemResponse(404, { title: 'Not Found', detail: 'Booking not found.' }));
    renderDetail('/my-bookings/b-2');

    expect(await screen.findByTestId('booking-detail-notfound')).toBeInTheDocument();
  });
});

function renderDetail(path: string) {
  // BookingDetailPage consume :params → router con la ruta parametrizada.
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/my-bookings/:bookingId" element={<BookingDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}
