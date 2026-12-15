import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { MyBookingsPage } from './MyBookingsPage';
import { BookingDetailPage } from './BookingDetailPage';
import { ToastProvider } from '../components/Toast';
import { invalidateReferenceData } from '../api/reference';
import { installFetchMock, jsonResponse, problemResponse } from '../../tests/fetchMock';
import {
  BOOKING_CANCELLED,
  BOOKING_CONFIRMED,
  ROOM_LIST_ONE_PAGE,
  ROOM_SALA_A,
} from '../../tests/fixtures/api';

const PAST_CONFIRMED = {
  ...BOOKING_CONFIRMED,
  bookingId: 'b-past',
  startTime: '2026-01-15T10:00:00Z',
  endTime: '2026-01-15T11:00:00Z',
};

function mockBookingsBackend(bookings: unknown[]): void {
  installFetchMock((url) => {
    const path = url.replace(/^\/api/, '');
    if (path.startsWith('/rooms')) {
      return jsonResponse(200, ROOM_LIST_ONE_PAGE);
    }
    if (path.startsWith('/bookings')) {
      return jsonResponse(200, {
        bookings,
        pagination: { page: 1, pageSize: 20, total: bookings.length },
      });
    }
    return jsonResponse(404, {});
  });
}

function renderBookings(): void {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/bookings']}>
        <Routes>
          <Route path="/bookings" element={<MyBookingsPage />} />
          <Route path="/bookings/:bookingId" element={<BookingDetailPage />} />
          <Route path="*" element={<div data-testid="navigated" />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('E5 my bookings (FR5.1, FR5.2, FR5.5)', () => {
  beforeEach(() => {
    invalidateReferenceData();
  });

  it('lists bookings with room, date, time range, status badges and actions (FR5.1)', async () => {
    mockBookingsBackend([BOOKING_CONFIRMED, BOOKING_CANCELLED, PAST_CONFIRMED]);
    renderBookings();
    expect(await screen.findByTestId('table')).toBeInTheDocument();
    expect(screen.getByTestId(`booking-room-${BOOKING_CONFIRMED.bookingId}`)).toHaveTextContent(
      'Sala A',
    );
    expect(screen.getByTestId(`booking-status-${BOOKING_CONFIRMED.bookingId}`)).toHaveTextContent(
      'Upcoming',
    );
    expect(screen.getByTestId(`booking-status-${BOOKING_CANCELLED.bookingId}`)).toHaveTextContent(
      'Cancelled',
    );
    expect(screen.getByTestId(`booking-status-${PAST_CONFIRMED.bookingId}`)).toHaveTextContent(
      'Past',
    );
    // Cancel is offered ONLY for upcoming bookings (FR5.1).
    expect(screen.getByTestId(`cancel-booking-${BOOKING_CONFIRMED.bookingId}`)).toBeInTheDocument();
    expect(
      screen.queryByTestId(`cancel-booking-${PAST_CONFIRMED.bookingId}`),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByTestId(`cancel-booking-${BOOKING_CANCELLED.bookingId}`),
    ).not.toBeInTheDocument();
  });

  it('sorts rows client-side over the loaded page (FR5.5, ASM5)', async () => {
    mockBookingsBackend([BOOKING_CONFIRMED, PAST_CONFIRMED]);
    const user = userEvent.setup();
    renderBookings();
    await screen.findByTestId('table');
    // Default order is the API's created_at DESC; sort by Room asc.
    await user.click(screen.getByTestId('table-sort-room'));
    const rows = screen.getAllByRole('row');
    expect(rows[1]).toHaveTextContent('Sala A');
  });

  it('shows the empty state with the CTA to /rooms (FR5.2)', async () => {
    mockBookingsBackend([]);
    const user = userEvent.setup();
    renderBookings();
    expect(await screen.findByTestId('bookings-empty')).toHaveTextContent(
      'No bookings yet. Book your first room!',
    );
    await user.click(screen.getByTestId('bookings-empty-cta'));
    await waitFor(() => expect(screen.getByTestId('navigated')).toBeInTheDocument());
  });

  it('toasts on list failures (FR5.2)', async () => {
    installFetchMock(() => problemResponse(503, { title: 'Service Unavailable', status: 503 }));
    renderBookings();
    expect(await screen.findByTestId('toast-error')).toHaveTextContent('Failed to load bookings');
  });
});

describe('E6 booking detail (FR5.3)', () => {
  beforeEach(() => {
    invalidateReferenceData();
  });

  it('shows room with capacity/location, date, time range, badge and created_at (FR5.3)', async () => {
    installFetchMock((url) => {
      const path = url.replace(/^\/api/, '');
      if (path.startsWith('/rooms')) {
        return jsonResponse(200, ROOM_LIST_ONE_PAGE);
      }
      if (path.startsWith('/bookings')) {
        return jsonResponse(200, BOOKING_CONFIRMED);
      }
      return jsonResponse(404, {});
    });
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/bookings/b-1']}>
          <Routes>
            <Route path="/bookings/:bookingId" element={<BookingDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
    expect(await screen.findByTestId('detail-room')).toHaveTextContent(
      'Sala A (capacity 10, P1)',
    );
    expect(screen.getByTestId('detail-date')).toHaveTextContent('2026-12-15');
    expect(screen.getByTestId('detail-time-range')).toHaveTextContent('10:00–11:00');
    expect(screen.getByTestId('detail-status')).toHaveTextContent('Upcoming');
    expect(screen.getByTestId('detail-created-at')).toHaveTextContent('2026-12-14 09:00:00Z');
    // Upcoming bookings can be cancelled from the detail view.
    expect(screen.getByTestId('detail-cancel')).toBeInTheDocument();
  });

  it('toasts "Booking not found" on 404 (FR5.3)', async () => {
    installFetchMock(() => problemResponse(404, { title: 'Not Found', status: 404 }));
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/bookings/missing']}>
          <Routes>
            <Route path="/bookings/:bookingId" element={<BookingDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
    expect(await screen.findByTestId('toast-error')).toHaveTextContent('Booking not found');
  });

  it('toasts "Access denied" on 403 (FR5.3)', async () => {
    installFetchMock(() => problemResponse(403, { title: 'Forbidden', status: 403 }));
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/bookings/other']}>
          <Routes>
            <Route path="/bookings/:bookingId" element={<BookingDetailPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
    expect(await screen.findByTestId('toast-error')).toHaveTextContent('Access denied');
  });
});

describe('E7 cancel booking (FR5.4)', () => {
  beforeEach(() => {
    invalidateReferenceData();
  });

  it('cancels without a reason body and refreshes the list (FR5.4)', async () => {
    const cancelledBooking = { ...BOOKING_CONFIRMED, status: 'cancelled' as const };
    let cancelled = false;
    const { calls } = installFetchMock((url) => {
      const path = url.replace(/^\/api/, '');
      if (path.startsWith('/rooms')) {
        return jsonResponse(200, ROOM_LIST_ONE_PAGE);
      }
      if (path.includes(BOOKING_CONFIRMED.bookingId)) {
        cancelled = true;
        return jsonResponse(200, cancelledBooking);
      }
      // List endpoint: confirmed until the DELETE happens, cancelled after.
      return jsonResponse(200, {
        bookings: [cancelled ? cancelledBooking : BOOKING_CONFIRMED],
        pagination: { page: 1, pageSize: 20, total: 1 },
      });
    });
    const user = userEvent.setup();
    renderBookings();
    await screen.findByTestId('table');
    await user.click(screen.getByTestId(`cancel-booking-${BOOKING_CONFIRMED.bookingId}`));
    expect(await screen.findByTestId('cancel-modal')).toBeInTheDocument();
    expect(screen.getByTestId('cancel-summary')).toHaveTextContent('Sala A, 2026-12-15, 10:00–11:00');
    await user.click(screen.getByTestId('cancel-confirm'));
    expect(await screen.findByTestId('toast-success')).toHaveTextContent(
      'Booking cancelled. Room is now available.',
    );
    const deleteCall = calls.find(
      (call) => call.method === 'DELETE' && call.url.includes(BOOKING_CONFIRMED.bookingId),
    );
    expect(deleteCall).toBeTruthy();
    // The approved E7 sends NO reason field (documented decision).
    expect(deleteCall?.body).toBeUndefined();
  });

  it('toasts "Cannot cancel: booking already started" on 409 (FR5.4)', async () => {
    installFetchMock((url) => {
      const path = url.replace(/^\/api/, '');
      if (path.startsWith('/rooms')) {
        return jsonResponse(200, ROOM_LIST_ONE_PAGE);
      }
      if (path.includes(BOOKING_CONFIRMED.bookingId)) {
        return problemResponse(409, {
          title: 'Conflict',
          status: 409,
          detail: 'Booking already started',
        });
      }
      return jsonResponse(200, {
        bookings: [BOOKING_CONFIRMED],
        pagination: { page: 1, pageSize: 20, total: 1 },
      });
    });
    const user = userEvent.setup();
    renderBookings();
    await screen.findByTestId('table');
    await user.click(screen.getByTestId(`cancel-booking-${BOOKING_CONFIRMED.bookingId}`));
    await user.click(await screen.findByTestId('cancel-confirm'));
    expect(await screen.findByTestId('toast-error')).toHaveTextContent(
      'Cannot cancel: booking already started',
    );
  });

  it('keeps the booking when "Keep Booking" is clicked', async () => {
    mockBookingsBackend([BOOKING_CONFIRMED]);
    const user = userEvent.setup();
    renderBookings();
    await screen.findByTestId('table');
    await user.click(screen.getByTestId(`cancel-booking-${BOOKING_CONFIRMED.bookingId}`));
    await user.click(screen.getByTestId('cancel-keep'));
    expect(screen.queryByTestId('cancel-modal')).not.toBeInTheDocument();
  });
});

describe('Sala A catalog sanity for E5 room resolution', () => {
  it('resolves booking.roomId through the active-room catalog', async () => {
    mockBookingsBackend([BOOKING_CONFIRMED]);
    renderBookings();
    await screen.findByTestId('table');
    expect(screen.getByTestId(`booking-room-${BOOKING_CONFIRMED.bookingId}`)).toHaveTextContent(
      ROOM_SALA_A.name,
    );
  });
});
