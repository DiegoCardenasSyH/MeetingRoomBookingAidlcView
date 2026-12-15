import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { RoomsScreen } from './RoomsScreen';
import { BookingModal } from './BookingModal';
import { ToastProvider } from '../components/Toast';
import { invalidateReferenceData } from '../api/reference';
import { installFetchMock, jsonResponse, problemResponse } from '../../tests/fetchMock';
import {
  AVAILABILITY_CONFLICT_SALA_A,
  BUSINESS_HOURS,
  HOLIDAY_LIST,
  ROOM_SALA_A,
  ROOM_SALA_B,
  ROOM_LIST_ONE_PAGE,
} from '../../tests/fixtures/api';

/** Answers every documented endpoint the rooms screen consumes. */
function mockRoomsBackend(options?: {
  availabilityStatus?: number;
  availabilityBody?: unknown;
}): void {
  installFetchMock((url) => {
    const path = url.replace(/^\/api/, '');
    if (path.startsWith('/config/business-hours/holidays')) {
      return jsonResponse(200, HOLIDAY_LIST);
    }
    if (path.startsWith('/config/business-hours')) {
      return jsonResponse(200, BUSINESS_HOURS);
    }
    if (path.startsWith('/rooms/availability')) {
      if (options?.availabilityStatus) {
        return problemResponse(options.availabilityStatus, options.availabilityBody ?? {});
      }
      return jsonResponse(200, [
        { roomId: ROOM_SALA_A.roomId, available: false, room: ROOM_SALA_A, conflictingBooking: AVAILABILITY_CONFLICT_SALA_A.conflictingBooking },
        { roomId: ROOM_SALA_B.roomId, available: true, room: ROOM_SALA_B },
      ]);
    }
    if (path.startsWith('/rooms')) {
      return jsonResponse(200, ROOM_LIST_ONE_PAGE);
    }
    return jsonResponse(404, {});
  });
}

function renderRooms(path = '/rooms'): void {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[path]}>
        <RoomsScreen />
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('E2/E3 rooms + availability calendar (FR2.1-FR2.2, FR3.1-FR3.3)', () => {
  beforeEach(() => {
    invalidateReferenceData();
  });

  it('renders the room list with capacity, location and Book buttons (FR2.1)', async () => {
    mockRoomsBackend();
    renderRooms();
    expect(await screen.findByTestId(`room-card-${ROOM_SALA_A.roomId}`)).toBeInTheDocument();
    expect(screen.getByTestId(`room-card-${ROOM_SALA_B.roomId}`)).toHaveTextContent('Sala B');
    expect(screen.getByTestId(`book-room-${ROOM_SALA_A.roomId}`)).toBeInTheDocument();
  });

  it('renders the day grid with Booked and Free cells and tooltips (FR3.1, FR3.3)', async () => {
    mockRoomsBackend();
    renderRooms('/rooms?date=2026-12-15');
    const grid = await screen.findByTestId('calendar-grid');
    expect(grid).toBeInTheDocument();
    // First slot 08:00: Sala A booked (tooltip), Sala B free.
    const bookedCell = screen.getByTestId(`cell-${ROOM_SALA_A.roomId}-2026-12-15T08:00:00Z`);
    expect(bookedCell).toHaveAttribute('aria-label', 'Sala A, 08:00, Booked');
    // The tooltip shows the real conflicting booking's range (metadata from
    // the availability answer), not the slot boundaries.
    expect(bookedCell.getAttribute('title')).toContain('Booked 10:00–11:00');
    const freeCell = screen.getByTestId(`cell-${ROOM_SALA_B.roomId}-2026-12-15T08:00:00Z`);
    expect(freeCell).toHaveAttribute('aria-label', 'Sala B, 08:00, Available');
    expect(freeCell.tagName).toBe('BUTTON');
  });

  it('shows the informative outside-hours state for a holiday day (FR3.2)', async () => {
    mockRoomsBackend();
    renderRooms('/rooms?date=2026-12-25'); // HOLIDAY fixture date
    expect(await screen.findByTestId('calendar-outside-hours')).toBeInTheDocument();
  });

  it('toasts on 503 availability failures (FR3.2)', async () => {
    mockRoomsBackend({
      availabilityStatus: 503,
      availabilityBody: { title: 'Service Unavailable', status: 503 },
    });
    renderRooms('/rooms?date=2026-12-15');
    expect(await screen.findByTestId('toast-error')).toHaveTextContent(
      'Availability service is temporarily unavailable',
    );
  });

  it('navigates to the preloaded booking modal when a free cell is clicked (FR3.3)', async () => {
    mockRoomsBackend();
    const user = userEvent.setup();
    // In the app, /bookings/new renders RoomsScreen with the modal open;
    // clicking a free cell navigates there with the preloaded params.
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/rooms?date=2026-12-15']}>
          <RoomsScreen withBookingModal />
        </MemoryRouter>
      </ToastProvider>,
    );
    const freeCell = await screen.findByTestId(`cell-${ROOM_SALA_B.roomId}-2026-12-15T08:00:00Z`);
    await user.click(freeCell);
    await waitFor(() => expect(screen.getByTestId('booking-modal')).toBeInTheDocument());
    expect(screen.getByTestId('booking-room-name')).toHaveTextContent('Sala B');
    expect(screen.getByTestId('booking-date')).toHaveTextContent('2026-12-15');
    expect((screen.getByTestId('booking-start') as HTMLSelectElement).value).toBe('08:00');
  });
});

describe('E4 create booking modal (FR4.1-FR4.4)', () => {
  const renderModal = (initialStart?: string): void => {
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/bookings/new']}>
          <Routes>
            <Route
              path="*"
              element={
                <BookingModal
                  room={ROOM_SALA_A}
                  date="2026-12-15"
                  initialStart={initialStart}
                  businessHours={BUSINESS_HOURS}
                  onClose={() => undefined}
                />
              }
            />
          </Routes>
        </MemoryRouter>
      </ToastProvider>,
    );
  };

  it('pre-fills an auto-generated UUID idempotency key (FR4.1)', () => {
    renderModal();
    const key = (screen.getByTestId('booking-idempotency-key') as HTMLInputElement).value;
    expect(key).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('requires both times inline before calling the API (FR4.1)', async () => {
    const { calls } = mockNoBookingCall();
    const user = userEvent.setup();
    renderModal();
    // The end select only offers slots >= start + 30 (mockup E4).
    await user.selectOptions(screen.getByTestId('booking-start'), '10:00');
    await user.click(screen.getByTestId('booking-submit'));
    expect(screen.getByTestId('booking-start-error')).toHaveTextContent(
      'Start and end times are required',
    );
    expect(calls.filter((call) => call.url.includes('/bookings'))).toHaveLength(0);
  });

  function mockNoBookingCall(): { calls: ReturnType<typeof installFetchMock>['calls'] } {
    return installFetchMock(() => jsonResponse(500, {}));
  }

  it('creates a booking on 201 with the Idempotency-Key header and navigates to E6 (FR4.2)', async () => {
    const { calls } = installFetchMock((url) => {
      if (url.includes('/bookings')) {
        return jsonResponse(201, { bookingId: 'b-new', roomId: ROOM_SALA_A.roomId });
      }
      return jsonResponse(404, {});
    });
    const user = userEvent.setup();
    renderModal('2026-12-15T10:00:00Z');
    await user.selectOptions(screen.getByTestId('booking-end'), '11:00');
    await user.click(screen.getByTestId('booking-submit'));
    expect(await screen.findByTestId('toast-success')).toHaveTextContent('Booking confirmed!');
    const call = calls.find((entry) => entry.url.includes('/bookings'));
    expect(call?.headers?.get('Idempotency-Key')).toBeTruthy();
    expect(JSON.parse(call?.body ?? '{}')).toEqual({
      roomId: ROOM_SALA_A.roomId,
      startTime: '2026-12-15T10:00:00Z',
      endTime: '2026-12-15T11:00:00Z',
    });
  });

  it('offers the up-to-3 API suggestions as quick actions on 409 (FR4.3)', async () => {
    installFetchMock((url) => {
      if (url.includes('/bookings')) {
        return problemResponse(409, {
          title: 'Conflict',
          status: 409,
          detail: 'Room already booked for this time',
          conflictingBooking: { bookingId: 'b-1', startTime: '2026-12-15T10:00:00Z', endTime: '2026-12-15T11:00:00Z' },
          suggestions: [
            { start: '2026-12-15T11:00:00Z', end: '2026-12-15T12:00:00Z' },
            { start: '2026-12-15T14:00:00Z', end: '2026-12-15T15:00:00Z' },
          ],
        });
      }
      return jsonResponse(404, {});
    });
    const user = userEvent.setup();
    renderModal('2026-12-15T10:00:00Z');
    await user.selectOptions(screen.getByTestId('booking-end'), '11:00');
    await user.click(screen.getByTestId('booking-submit'));
    expect(await screen.findByTestId('toast-error')).toHaveTextContent(
      'Room booked for this time. Try another slot.',
    );
    const suggestions = await screen.findByTestId('booking-suggestions');
    expect(suggestions).toHaveTextContent('11:00–12:00');
    // Applying a suggestion sets the times and regenerates the key (new attempt).
    const keyBefore = (screen.getByTestId('booking-idempotency-key') as HTMLInputElement).value;
    await user.click(screen.getByTestId('suggestion-11:00-12:00'));
    expect((screen.getByTestId('booking-start') as HTMLSelectElement).value).toBe('11:00');
    expect((screen.getByTestId('booking-end') as HTMLSelectElement).value).toBe('12:00');
    expect((screen.getByTestId('booking-idempotency-key') as HTMLInputElement).value).not.toBe(keyBefore);
  });

  it('renders the 400 problem errors inline (FR4.4)', async () => {
    installFetchMock((url) => {
      if (url.includes('/bookings')) {
        return problemResponse(400, {
          title: 'Bad Request',
          status: 400,
          detail: 'Outside Hours',
          errors: ['body.startTime: Outside business hours'],
        });
      }
      return jsonResponse(404, {});
    });
    const user = userEvent.setup();
    renderModal('2026-12-15T10:00:00Z');
    await user.selectOptions(screen.getByTestId('booking-end'), '11:00');
    await user.click(screen.getByTestId('booking-submit'));
    expect(await screen.findByTestId('booking-api-error')).toHaveTextContent(
      'body.startTime: Outside business hours',
    );
  });

  it('is absent from the DOM until dismissed — Cancel closes without POSTing', async () => {
    const { calls } = installFetchMock(() => jsonResponse(404, {}));
    const user = userEvent.setup();
    let closed = false;
    render(
      <ToastProvider>
        <MemoryRouter initialEntries={['/']}>
          <BookingModal
            room={ROOM_SALA_A}
            date="2026-12-15"
            businessHours={BUSINESS_HOURS}
            onClose={() => {
              closed = true;
            }}
          />
        </MemoryRouter>
      </ToastProvider>,
    );
    await user.click(screen.getByTestId('booking-cancel'));
    expect(closed).toBe(true);
    expect(calls.filter((call) => call.url.includes('/bookings'))).toHaveLength(0);
  });

  it('keeps the modal usable across a failed retry (network error toast)', async () => {
    installFetchMock((url) => {
      if (url.includes('/bookings')) {
        return Promise.reject(new TypeError('network down'));
      }
      return jsonResponse(404, {});
    });
    const user = userEvent.setup();
    renderModal('2026-12-15T10:00:00Z');
    await user.selectOptions(screen.getByTestId('booking-end'), '11:00');
    await user.click(screen.getByTestId('booking-submit'));
    expect(await screen.findByTestId('toast-error')).toHaveTextContent('Booking failed. Please try again.');
    expect(await screen.findByTestId('booking-modal')).toBeInTheDocument();
  });
});

describe('availability polling sanity (E2/E3 data flow)', () => {
  beforeEach(() => {
    invalidateReferenceData();
  });

  it('issues one availability query per 30-minute slot of the visible day', async () => {
    const { calls } = installFetchMock((url) => {
      const path = url.replace(/^\/api/, '');
      if (path.startsWith('/config/business-hours/holidays')) {
        return jsonResponse(200, HOLIDAY_LIST);
      }
      if (path.startsWith('/config/business-hours')) {
        return jsonResponse(200, BUSINESS_HOURS);
      }
      if (path.startsWith('/rooms/availability')) {
        return jsonResponse(200, [{ roomId: ROOM_SALA_A.roomId, available: true, room: ROOM_SALA_A }]);
      }
      if (path.startsWith('/rooms')) {
        return jsonResponse(200, ROOM_LIST_ONE_PAGE);
      }
      return jsonResponse(404, {});
    });
    renderRooms('/rooms?date=2026-12-15');
    await screen.findByTestId('calendar-grid');
    await waitFor(() => {
      const availabilityCalls = calls.filter((call) => call.url.includes('/rooms/availability'));
      expect(availabilityCalls).toHaveLength(20); // 08:00-18:00 -> 20 slots
    });
  });
});
