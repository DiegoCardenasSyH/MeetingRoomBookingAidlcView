import { beforeEach, describe, expect, it } from 'vitest';
import { configureApi } from './client';
import {
  cancelBooking,
  createHoliday,
  createRoom,
  deactivateRoom,
  deleteHoliday,
  getAvailability,
  getBooking,
  getBusinessHours,
  getHealth,
  getHealthLive,
  getHealthReady,
  getMetrics,
  getRateLimit,
  getRoom,
  listAudit,
  listBookings,
  listHolidays,
  listRooms,
  refresh,
  renameHoliday,
  updateBusinessHours,
  updateRateLimit,
  updateRoom,
} from './endpoints';
import { installFetchMock, jsonResponse, type RecordedRequest } from '../../tests/fetchMock';
import { AUDIT_CREATED, BOOKING_CONFIRMED, BUSINESS_HOURS } from '../../tests/fixtures/api';

/**
 * Contract tests for the 23 documented routes (CON2): every wrapper must hit
 * the exact method/path/query/body the api-documentation.md specifies.
 */
describe('endpoints contract (routes 1-23)', () => {
  let calls: RecordedRequest[];
  const lastCall = (): RecordedRequest => calls[calls.length - 1] as RecordedRequest;

  /** Installs the mock for this test and keeps its recorded calls. */
  function mock(handler: Parameters<typeof installFetchMock>[0]): void {
    calls = installFetchMock(handler).calls;
  }

  beforeEach(() => {
    configureApi({ getAccessToken: () => 'token', onUnauthorized: async () => false });
    mock(() => jsonResponse(200, {}));
  });

  it('route 1-2: auth login and refresh POST their bodies', async () => {
    mock(() => jsonResponse(200, {}));
    await refresh({ refreshToken: 'r-token' });
    expect(lastCall().method).toBe('POST');
    expect(lastCall().url).toBe('/api/auth/refresh');
    expect(JSON.parse(lastCall().body ?? '{}')).toEqual({ refreshToken: 'r-token' });
  });

  it('routes 3-7: room catalog endpoints', async () => {
    mock(() => jsonResponse(200, {}));
    await listRooms();
    expect(lastCall().url).toBe('/api/rooms');
    await getRoom('room-1');
    expect(lastCall().url).toBe('/api/rooms/room-1');
    await createRoom({ name: 'Sala A', capacity: 10, location: 'P1' });
    expect(lastCall().method).toBe('POST');
    expect(JSON.parse(lastCall().body ?? '{}')).toEqual({
      name: 'Sala A',
      capacity: 10,
      location: 'P1',
    });
    await updateRoom('room-1', { capacity: 12 });
    expect(lastCall().method).toBe('PUT');
    expect(JSON.parse(lastCall().body ?? '{}')).toEqual({ capacity: 12 });
    await deactivateRoom('room-1');
    expect(lastCall().method).toBe('DELETE');
    expect(lastCall().url).toBe('/api/rooms/room-1');
  });

  it('route 8: availability query carries minute-precision start/end', async () => {
    mock(() => jsonResponse(200, []));
    await getAvailability('2026-12-15T08:00:00Z', '2026-12-15T08:30:00Z');
    expect(lastCall().url).toBe(
      '/api/rooms/availability?start=2026-12-15T08%3A00%3A00Z&end=2026-12-15T08%3A30%3A00Z',
    );
  });

  it('routes 9-12: booking endpoints', async () => {
    mock(() => jsonResponse(200, BOOKING_CONFIRMED));
    await listBookings({ userId: 'u-1', page: 2, pageSize: 50 });
    expect(lastCall().url).toBe('/api/bookings?page=2&pageSize=50&userId=u-1');
    await listBookings();
    expect(lastCall().url).toBe('/api/bookings');
    await getBooking('b-1');
    expect(lastCall().url).toBe('/api/bookings/b-1');
    await cancelBooking('b-1');
    expect(lastCall().method).toBe('DELETE');
    expect(lastCall().body).toBeUndefined();
    await cancelBooking('b-1', 'changed plans');
    expect(JSON.parse(lastCall().body ?? '{}')).toEqual({ reason: 'changed plans' });
  });

  it('routes 13-18: business hours and holidays', async () => {
    mock(() => jsonResponse(200, {}));
    await getBusinessHours();
    expect(lastCall().url).toBe('/api/config/business-hours');
    await updateBusinessHours(BUSINESS_HOURS);
    expect(lastCall().method).toBe('PUT');
    await listHolidays();
    expect(lastCall().url).toBe('/api/config/business-hours/holidays');
    await createHoliday({ date: '2026-12-25', name: 'Christmas' });
    expect(lastCall().method).toBe('POST');
    await renameHoliday('2026-12-25', 'Christmas Day');
    expect(lastCall().method).toBe('PUT');
    expect(lastCall().url).toBe('/api/config/business-hours/holidays?date=2026-12-25');
    expect(JSON.parse(lastCall().body ?? '{}')).toEqual({ name: 'Christmas Day' });
    await deleteHoliday('2026-12-25');
    expect(lastCall().method).toBe('DELETE');
    expect(lastCall().url).toBe('/api/config/business-hours/holidays?date=2026-12-25');
  });

  it('routes 19-20: rate limit config', async () => {
    mock(() => jsonResponse(200, {}));
    await getRateLimit();
    expect(lastCall().url).toBe('/api/config/rate-limit');
    await updateRateLimit({ configKey: 'rate-limit', requestsPerMinute: 10, windowSeconds: 60 });
    expect(lastCall().method).toBe('PUT');
  });

  it('route 21: audit query maps every filter', async () => {
    mock((_url) =>
      jsonResponse(200, { entries: [AUDIT_CREATED], pagination: { page: 1, pageSize: 50, total: 1 } }),
    );
    await listAudit({
      action: 'BookingCreated',
      userId: 'u-1',
      roomId: 'r-1',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    });
    expect(lastCall().url).toBe(
      '/api/audit?pageSize=50&action=BookingCreated&userId=u-1&roomId=r-1&startDate=2026-12-01&endDate=2026-12-31',
    );
  });

  it('routes 22-23: health probes and metrics text', async () => {
    mock(() => jsonResponse(200, { status: 'ok' }));
    await getHealth();
    expect(lastCall().url).toBe('/api/health');
    await getHealthLive();
    expect(lastCall().url).toBe('/api/health/live');
    await getHealthReady();
    expect(lastCall().url).toBe('/api/health/ready');
    mock(() => new Response('bookings_created_total 3\n', { status: 200 }));
    await expect(getMetrics()).resolves.toContain('bookings_created_total');
  });
});
