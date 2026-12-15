import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AdminRoomsPage } from './AdminRoomsPage';
import { AdminBookingsPage } from './AdminBookingsPage';
import { BusinessHoursPage } from './BusinessHoursPage';
import { HolidaysPage } from './HolidaysPage';
import { RateLimitPage } from './RateLimitPage';
import { AuditPage } from './AuditPage';
import { ToastProvider } from '../../components/Toast';
import { invalidateReferenceData } from '../../api/reference';
import { installFetchMock, jsonResponse, problemResponse } from '../../../tests/fetchMock';
import {
  AUDIT_CANCELLED,
  AUDIT_CREATED,
  BOOKING_CONFIRMED,
  BUSINESS_HOURS,
  HOLIDAY,
  HOLIDAY_LIST,
  ROOM_LIST_ONE_PAGE,
  ROOM_SALA_A,
} from '../../../tests/fixtures/api';
import type { AuditEntry } from '../../domain/types';

/** Strips the /api proxy prefix so mocks match the documented paths. */
const pathOf = (url: string): string => url.replace(/^\/api/, '');

function renderAdmin(screen: React.ReactElement, routerPath = '/'): void {
  render(
    <ToastProvider>
      <MemoryRouter initialEntries={[routerPath]}>{screen}</MemoryRouter>
    </ToastProvider>,
  );
}

describe('A2/A3 admin rooms (FR2.3-FR2.5)', () => {
  beforeEach(() => {
    invalidateReferenceData();
  });

  it('renders the sortable, filterable room table with status badges (FR2.3)', async () => {
    installFetchMock((url) =>
      pathOf(url).startsWith('/rooms') ? jsonResponse(200, ROOM_LIST_ONE_PAGE) : jsonResponse(404, {}),
    );
    renderAdmin(<AdminRoomsPage />);
    expect(await screen.findByTestId('table')).toBeInTheDocument();
    expect(screen.getByText('Sala A')).toBeInTheDocument();
    expect(screen.getByText('Sala B')).toBeInTheDocument();
    expect(screen.getByTestId('table-sort-name')).toBeInTheDocument();
    // Client filter narrows the loaded page.
    const user = userEvent.setup();
    await user.type(screen.getByTestId('rooms-filter'), 'Sala B');
    expect(screen.queryByText('Sala A')).not.toBeInTheDocument();
    expect(screen.getByText('Sala B')).toBeInTheDocument();
  });

  it('edits a room inline with PUT and toasts the update (FR2.3)', async () => {
    const { calls } = installFetchMock((url) =>
      pathOf(url) === `/rooms/${ROOM_SALA_A.roomId}`
        ? jsonResponse(200, { ...ROOM_SALA_A, capacity: 12 })
        : jsonResponse(200, ROOM_LIST_ONE_PAGE),
    );
    const user = userEvent.setup();
    renderAdmin(<AdminRoomsPage />);
    await screen.findByTestId('table');
    await user.click(screen.getByTestId(`edit-room-${ROOM_SALA_A.roomId}`));
    await user.clear(screen.getByTestId(`edit-capacity-${ROOM_SALA_A.roomId}`));
    await user.type(screen.getByTestId(`edit-capacity-${ROOM_SALA_A.roomId}`), '12');
    await user.click(screen.getByTestId(`save-room-${ROOM_SALA_A.roomId}`));
    expect(await screen.findByTestId('toast-success')).toHaveTextContent('Room updated');
    const putCall = calls.find((call) => call.method === 'PUT');
    expect(putCall?.url).toBe(`/api/rooms/${ROOM_SALA_A.roomId}`);
    expect(JSON.parse(putCall?.body ?? '{}')).toMatchObject({ capacity: 12 });
  });

  it('shows inline 400 errors on invalid room updates (FR2.4 via edit)', async () => {
    installFetchMock((url) =>
      pathOf(url) === `/rooms/${ROOM_SALA_A.roomId}`
        ? problemResponse(400, {
            title: 'Bad Request',
            status: 400,
            errors: ['capacity: Number must be greater than or equal to 1'],
          })
        : jsonResponse(200, ROOM_LIST_ONE_PAGE),
    );
    const user = userEvent.setup();
    renderAdmin(<AdminRoomsPage />);
    await screen.findByTestId('table');
    await user.click(screen.getByTestId(`edit-room-${ROOM_SALA_A.roomId}`));
    await user.click(screen.getByTestId(`save-room-${ROOM_SALA_A.roomId}`));
    expect(await screen.findByTestId(`edit-error-${ROOM_SALA_A.roomId}`)).toHaveTextContent(
      'capacity: Number must be greater than or equal to 1',
    );
  });

  it('lists blockingBookings when deactivation is blocked with 409 (FR2.3, AC2.5.2)', async () => {
    installFetchMock((url) =>
      pathOf(url) === `/rooms/${ROOM_SALA_A.roomId}`
        ? problemResponse(409, {
            title: 'Conflict',
            status: 409,
            detail: 'Room has bookings that have not ended yet',
            blockingBookings: [
              {
                bookingId: 'b-block-1',
                startTime: '2026-12-15T10:00:00Z',
                endTime: '2026-12-15T11:00:00Z',
              },
            ],
          })
        : jsonResponse(200, ROOM_LIST_ONE_PAGE),
    );
    const user = userEvent.setup();
    renderAdmin(<AdminRoomsPage />);
    await screen.findByTestId('table');
    await user.click(screen.getByTestId(`deactivate-room-${ROOM_SALA_A.roomId}`));
    await user.click(await screen.findByTestId('deactivate-yes'));
    const blocked = await screen.findByTestId('blocking-bookings');
    expect(blocked).toHaveTextContent('2026-12-15 10:00:00Z – 2026-12-15 11:00:00Z');
  });

  it('creates a room through the A3 modal (FR2.4)', async () => {
    const { calls } = installFetchMock((url, init) => {
      if (url === '/api/rooms' && (init?.method ?? 'GET') === 'POST') {
        return jsonResponse(201, { ...ROOM_SALA_A, name: 'Sala C' });
      }
      return jsonResponse(200, ROOM_LIST_ONE_PAGE);
    });
    const user = userEvent.setup();
    renderAdmin(<AdminRoomsPage />);
    await screen.findByTestId('table');
    await user.click(screen.getByTestId('add-room'));
    await user.type(screen.getByTestId('add-room-name'), 'Sala C');
    await user.clear(screen.getByTestId('add-room-capacity'));
    await user.type(screen.getByTestId('add-room-capacity'), '6');
    await user.type(screen.getByTestId('add-room-location'), 'P3');
    await user.click(screen.getByTestId('add-room-submit'));
    expect(await screen.findByTestId('toast-success')).toHaveTextContent('Room created');
    const postCall = calls.find((call) => call.method === 'POST');
    expect(JSON.parse(postCall?.body ?? '{}')).toEqual({
      name: 'Sala C',
      capacity: 6,
      location: 'P3',
    });
  });

  it('shows the duplicate-name 409 inline in the add modal (FR2.4, AC2.3.3)', async () => {
    installFetchMock((url, init) => {
      if (url === '/api/rooms' && (init?.method ?? 'GET') === 'POST') {
        return problemResponse(409, {
          title: 'Conflict',
          status: 409,
          detail: 'Room name already exists',
        });
      }
      return jsonResponse(200, ROOM_LIST_ONE_PAGE);
    });
    const user = userEvent.setup();
    renderAdmin(<AdminRoomsPage />);
    await screen.findByTestId('table');
    await user.click(screen.getByTestId('add-room'));
    await user.type(screen.getByTestId('add-room-name'), 'Sala A');
    await user.type(screen.getByTestId('add-room-location'), 'P1');
    await user.click(screen.getByTestId('add-room-submit'));
    expect(await screen.findByTestId('add-room-error')).toHaveTextContent(
      'Room name already exists',
    );
  });
});

describe('A4 admin all bookings (FR6.1-FR6.2, decision Q6)', () => {
  beforeEach(() => {
    invalidateReferenceData();
  });

  it('filters by user on the SERVER (?userId=) and by room/status on the client (FR6.1)', async () => {
    const { calls } = installFetchMock((url) => {
      const path = pathOf(url);
      if (path.startsWith('/rooms')) {
        return jsonResponse(200, ROOM_LIST_ONE_PAGE);
      }
      if (path.startsWith('/bookings')) {
        const requestedUser = new URLSearchParams(url.split('?')[1] ?? '').get('userId');
        return jsonResponse(200, {
          bookings: requestedUser ? [] : [{ ...BOOKING_CONFIRMED, userId: 'user-1' }],
          pagination: { page: 1, pageSize: 50, total: requestedUser ? 0 : 1 },
        });
      }
      return jsonResponse(404, {});
    });
    const user = userEvent.setup();
    renderAdmin(<AdminBookingsPage />);
    await screen.findByTestId('table');
    expect(screen.getByTestId('table')).toHaveTextContent('user-1');
    // Server-side user filter: applied through the query string.
    await user.type(screen.getByTestId('filter-user'), 'user-2');
    await user.click(screen.getByTestId('apply-user-filter'));
    await waitFor(() => {
      const listCalls = calls.filter(
        (call) => call.url.startsWith('/api/bookings') && call.method === 'GET',
      );
      expect(listCalls.some((call) => call.url.includes('userId=user-2'))).toBe(true);
    });
    // Client-side filters operate over the loaded page; with the empty
    // server answer for user-2 the table shows its empty state.
    await user.selectOptions(screen.getByTestId('filter-status'), 'confirmed');
    expect(screen.getByTestId('table-empty')).toBeInTheDocument();
  });

  it('cancels any confirmed booking as admin override (FR6.2)', async () => {
    installFetchMock((url) => {
      const path = pathOf(url);
      if (path.startsWith('/rooms')) {
        return jsonResponse(200, ROOM_LIST_ONE_PAGE);
      }
      if (path.startsWith('/bookings/')) {
        return jsonResponse(200, { ...BOOKING_CONFIRMED, status: 'cancelled' });
      }
      return jsonResponse(200, {
        bookings: [{ ...BOOKING_CONFIRMED, userId: 'user-1' }],
        pagination: { page: 1, pageSize: 50, total: 1 },
      });
    });
    const user = userEvent.setup();
    renderAdmin(<AdminBookingsPage />);
    await screen.findByTestId('table');
    await user.click(screen.getByTestId(`admin-cancel-booking-${BOOKING_CONFIRMED.bookingId}`));
    await user.click(await screen.findByTestId('cancel-confirm'));
    expect(await screen.findByTestId('toast-success')).toHaveTextContent(
      'Booking cancelled. Room is now available.',
    );
  });
});

describe('A6 business hours (FR7.1)', () => {
  it('loads, saves with PUT and reloads the effective values on Reset', async () => {
    const { calls } = installFetchMock((url) =>
      url === '/api/config/business-hours'
        ? jsonResponse(200, BUSINESS_HOURS)
        : jsonResponse(404, {}),
    );
    const user = userEvent.setup();
    renderAdmin(<BusinessHoursPage />);
    expect(await screen.findByTestId('bh-timezone')).toHaveValue('UTC');
    expect(screen.getByTestId('bh-day-monday')).toBeChecked();
    expect(screen.getByTestId('bh-day-sunday')).not.toBeChecked();
    await user.click(screen.getByTestId('bh-day-saturday'));
    await user.click(screen.getByTestId('bh-save'));
    expect(await screen.findByTestId('toast-success')).toHaveTextContent('Business hours updated');
    const putCall = calls.find((call) => call.method === 'PUT');
    expect(JSON.parse(putCall?.body ?? '{}')).toMatchObject({
      configKey: 'business-hours',
      startTime: '08:00',
      endTime: '18:00',
    });
    expect(JSON.parse(putCall?.body ?? '{}').days).toContain('saturday');
    // Reset to Defaults reloads the currently effective values (FR7.1).
    await user.click(screen.getByTestId('bh-reset'));
    await waitFor(() => expect(screen.getByTestId('bh-day-saturday')).not.toBeChecked());
  });

  it('validates inline before saving (FR7.1)', async () => {
    installFetchMock((url) =>
      url === '/api/config/business-hours'
        ? jsonResponse(200, BUSINESS_HOURS)
        : problemResponse(400, {
            title: 'Bad Request',
            status: 400,
            detail: 'endTime must be after startTime',
          }),
    );
    const user = userEvent.setup();
    renderAdmin(<BusinessHoursPage />);
    await screen.findByTestId('bh-timezone');
    // Client-side: start time after end time fails validation without a call.
    await user.clear(screen.getByTestId('bh-start'));
    await user.type(screen.getByTestId('bh-start'), '19:00');
    await user.click(screen.getByTestId('bh-save'));
    expect(await screen.findByTestId('bh-error')).toHaveTextContent(
      'End time must be after start time',
    );
  });
});

/** Latest success toast: toasts stack for 5 s, so later ones share the id. */
function lastSuccessToast(): HTMLElement {
  const toasts = screen.getAllByTestId('toast-success');
  return toasts[toasts.length - 1] as HTMLElement;
}

describe('A8 holidays (FR7.2, decision Q5)', () => {
  it('lists, creates, renames and deletes holidays through routes 15-18', async () => {
    const { calls } = installFetchMock((url, init) => {
      const path = pathOf(url).split('?')[0]!;
      if (path === '/config/business-hours/holidays') {
        if ((init?.method ?? 'GET') === 'GET') {
          return jsonResponse(200, HOLIDAY_LIST);
        }
        return jsonResponse(201, HOLIDAY);
      }
      return jsonResponse(404, {});
    });
    const user = userEvent.setup();
    renderAdmin(<HolidaysPage />);
    expect(await screen.findByTestId('table')).toHaveTextContent('Christmas');
    // Create.
    await user.click(screen.getByTestId('add-holiday'));
    await user.type(screen.getByTestId('holiday-date'), '2027-01-01');
    await user.type(screen.getByTestId('holiday-name'), 'New Year');
    await user.click(screen.getByTestId('holiday-form-submit'));
    expect(await screen.findByTestId('toast-success')).toHaveTextContent('Holiday created');
    const post = calls.find((call) => call.method === 'POST');
    expect(JSON.parse(post?.body ?? '{}')).toEqual({ date: '2027-01-01', name: 'New Year' });
    // Rename.
    await user.click(screen.getByTestId(`rename-holiday-${HOLIDAY.date}`));
    await user.clear(screen.getByTestId('holiday-name'));
    await user.type(screen.getByTestId('holiday-name'), 'Christmas Day');
    await user.click(screen.getByTestId('holiday-form-submit'));
    await waitFor(() => expect(lastSuccessToast()).toHaveTextContent('Holiday renamed'));
    const put = calls.find((call) => call.method === 'PUT');
    expect(put?.url).toBe('/api/config/business-hours/holidays?date=2026-12-25');
    // Delete.
    await user.click(screen.getByTestId(`delete-holiday-${HOLIDAY.date}`));
    await user.click(screen.getByTestId('delete-holiday-yes'));
    await waitFor(() => expect(lastSuccessToast()).toHaveTextContent('Holiday deleted'));
    const del = calls.find((call) => call.method === 'DELETE');
    expect(del?.url).toBe('/api/config/business-hours/holidays?date=2026-12-25');
  });

  it('gives feedback on 404 for an unknown holiday date (FR7.2)', async () => {
    installFetchMock((url, init) => {
      const path = pathOf(url).split('?')[0]!;
      if (path === '/config/business-hours/holidays' && (init?.method ?? 'GET') === 'GET') {
        return jsonResponse(200, HOLIDAY_LIST);
      }
      return problemResponse(404, { title: 'Not Found', status: 404, detail: 'Holiday not found' });
    });
    const user = userEvent.setup();
    renderAdmin(<HolidaysPage />);
    await screen.findByTestId('table');
    await user.click(screen.getByTestId(`rename-holiday-${HOLIDAY.date}`));
    await user.clear(screen.getByTestId('holiday-name'));
    await user.type(screen.getByTestId('holiday-name'), 'X');
    await user.click(screen.getByTestId('holiday-form-submit'));
    expect(await screen.findByTestId('holiday-error')).toHaveTextContent('Holiday not found');
  });
});

describe('A7 rate limit (FR7.3, read-only)', () => {
  it('shows the current limits and offers no write control (FR7.3)', async () => {
    installFetchMock(() =>
      jsonResponse(200, { configKey: 'rate-limit', requestsPerMinute: 10, windowSeconds: 60 }),
    );
    renderAdmin(<RateLimitPage />);
    expect(await screen.findByTestId('rate-limit-requests')).toHaveTextContent(
      '10 requests/minute per user',
    );
    expect(screen.getByTestId('rate-limit-window')).toHaveTextContent('60 seconds');
    expect(screen.queryByTestId('rate-limit-save')).not.toBeInTheDocument();
  });
});

describe('A5 audit log (FR8.1-FR8.2, ASM6)', () => {
  const entries: AuditEntry[] = [AUDIT_CREATED, AUDIT_CANCELLED];

  it('lists entries with the ASM6 correlation mapping and filters (FR8.1)', async () => {
    const { calls } = installFetchMock((url) => {
      const path = pathOf(url);
      if (path.startsWith('/rooms')) {
        return jsonResponse(200, ROOM_LIST_ONE_PAGE);
      }
      if (path.startsWith('/audit')) {
        return jsonResponse(200, { entries, pagination: { page: 1, pageSize: 50, total: 2 } });
      }
      return jsonResponse(404, {});
    });
    renderAdmin(<AuditPage />);
    expect(await screen.findByTestId('table')).toBeInTheDocument();
    // BookingCreated -> idempotencyKey; BookingCancelled -> cancelledBy + reason presence.
    expect(screen.getByTestId(`audit-correlation-${AUDIT_CREATED.auditId}`)).toHaveTextContent(
      AUDIT_CREATED.idempotencyKey ?? '',
    );
    expect(screen.getByTestId(`audit-correlation-${AUDIT_CANCELLED.auditId}`)).toHaveTextContent(
      'EMP-1 (with reason)',
    );
    expect(screen.getByTestId(`audit-timestamp-${AUDIT_CREATED.auditId}`)).toBeInTheDocument();
    // Filters map into the query string.
    const user = userEvent.setup();
    await user.selectOptions(screen.getByTestId('audit-filter-action'), 'BookingCreated');
    await user.click(screen.getByTestId('audit-apply-filters'));
    await waitFor(() => {
      expect(calls.some((call) => call.url.includes('action=BookingCreated'))).toBe(true);
    });
  });

  it('renders access denied without the table on 403 (FR8.2)', async () => {
    installFetchMock((url) => {
      if (pathOf(url).startsWith('/rooms')) {
        return jsonResponse(200, ROOM_LIST_ONE_PAGE);
      }
      return problemResponse(403, { title: 'Forbidden', status: 403, detail: 'Admin access required' });
    });
    renderAdmin(<AuditPage />);
    expect(await screen.findByTestId('audit-denied')).toBeInTheDocument();
    expect(screen.queryByTestId('table')).not.toBeInTheDocument();
  });
});
