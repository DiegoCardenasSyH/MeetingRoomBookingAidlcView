/**
 * Typed endpoint functions for the 23 real backend routes (CON2: one place
 * per endpoint, nothing invented — api-documentation.md routes 1-23).
 */

import { apiRequest, apiText } from './client';
import { buildPaginationQuery } from '../domain/serializers';
import type {
  AuditFilter,
  AuditListResponse,
  AvailabilityResult,
  Booking,
  BookingCreateInput,
  BookingListResponse,
  BusinessHoursConfig,
  HealthResponse,
  Holiday,
  HolidayListResponse,
  LoginRequest,
  LoginSuccess,
  RateLimitConfig,
  RefreshRequest,
  Room,
  RoomCreateInput,
  RoomDeactivationResult,
  RoomListResponse,
  RoomUpdateInput,
} from '../domain/types';

// ---------------------------------------------------------------------------
// Auth (routes 1-2)
// ---------------------------------------------------------------------------

/** Route 1: POST /auth/login (employeeId or email + password). */
export function login(body: LoginRequest): Promise<LoginSuccess> {
  return apiRequest<LoginSuccess>('/auth/login', { method: 'POST', body });
}

/** Route 2: POST /auth/refresh (rotates the refresh token). */
export function refresh(body: RefreshRequest): Promise<LoginSuccess> {
  return apiRequest<LoginSuccess>('/auth/refresh', { method: 'POST', body });
}

// ---------------------------------------------------------------------------
// Rooms (routes 3-7)
// ---------------------------------------------------------------------------

/** Route 3: GET /rooms — paginated active-room catalog. */
export function listRooms(page?: number, pageSize?: number): Promise<RoomListResponse> {
  return apiRequest<RoomListResponse>(`/rooms${buildPaginationQuery(page, pageSize)}`);
}

/** Route 4: GET /rooms/{roomId} — active room detail (404 when deactivated). */
export function getRoom(roomId: string): Promise<Room> {
  return apiRequest<Room>(`/rooms/${encodeURIComponent(roomId)}`);
}

/** Route 5: POST /rooms — admin create (201). */
export function createRoom(body: RoomCreateInput): Promise<Room> {
  return apiRequest<Room>('/rooms', { method: 'POST', body });
}

/** Route 6: PUT /rooms/{roomId} — admin partial update incl. re-activation. */
export function updateRoom(roomId: string, body: RoomUpdateInput): Promise<Room> {
  return apiRequest<Room>(`/rooms/${encodeURIComponent(roomId)}`, { method: 'PUT', body });
}

/** Route 7: DELETE /rooms/{roomId} — admin soft-delete. */
export function deactivateRoom(roomId: string): Promise<RoomDeactivationResult> {
  return apiRequest<RoomDeactivationResult>(`/rooms/${encodeURIComponent(roomId)}`, {
    method: 'DELETE',
  });
}

// ---------------------------------------------------------------------------
// Availability (route 8)
// ---------------------------------------------------------------------------

/** Route 8: GET /rooms/availability?start&end (minute-precision UTC). */
export function getAvailability(start: string, end: string): Promise<AvailabilityResult[]> {
  const query = `?start=${encodeURIComponent(start)}&end=${encodeURIComponent(end)}`;
  return apiRequest<AvailabilityResult[]>('/rooms/availability', { query });
}

// ---------------------------------------------------------------------------
// Bookings (routes 9-12)
// ---------------------------------------------------------------------------

/** Route 9: POST /bookings — idempotent create (Idempotency-Key header). */
export function createBooking(
  body: BookingCreateInput,
  idempotencyKey: string,
): Promise<Booking> {
  return apiRequest<Booking>('/bookings', { method: 'POST', body, idempotencyKey });
}

/** Route 10: GET /bookings — own bookings; admin may filter by userId. */
export function listBookings(params: {
  userId?: string;
  page?: number;
  pageSize?: number;
} = {}): Promise<BookingListResponse> {
  const search = new URLSearchParams(buildPaginationQuery(params.page, params.pageSize));
  if (params.userId) {
    search.set('userId', params.userId);
  }
  const query = search.toString();
  return apiRequest<BookingListResponse>(`/bookings${query ? `?${query}` : ''}`);
}

/** Route 11: GET /bookings/{bookingId} — owner or admin. */
export function getBooking(bookingId: string): Promise<Booking> {
  return apiRequest<Booking>(`/bookings/${encodeURIComponent(bookingId)}`);
}

/** Route 12: DELETE /bookings/{bookingId} — owner before start / admin always. */
export function cancelBooking(bookingId: string, reason?: string): Promise<Booking> {
  return apiRequest<Booking>(`/bookings/${encodeURIComponent(bookingId)}`, {
    method: 'DELETE',
    body: reason === undefined ? undefined : { reason },
  });
}

// ---------------------------------------------------------------------------
// Configuration (routes 13-20)
// ---------------------------------------------------------------------------

/** Route 13: GET /config/business-hours — current config. */
export function getBusinessHours(): Promise<BusinessHoursConfig> {
  return apiRequest<BusinessHoursConfig>('/config/business-hours');
}

/** Route 14: PUT /config/business-hours — admin update. */
export function updateBusinessHours(body: BusinessHoursConfig): Promise<BusinessHoursConfig> {
  return apiRequest<BusinessHoursConfig>('/config/business-hours', { method: 'PUT', body });
}

/** Route 15: GET /config/business-hours/holidays. */
export function listHolidays(): Promise<HolidayListResponse> {
  return apiRequest<HolidayListResponse>('/config/business-hours/holidays');
}

/** Route 16: POST /config/business-hours/holidays — create (201). */
export function createHoliday(body: Holiday): Promise<Holiday> {
  return apiRequest<Holiday>('/config/business-hours/holidays', { method: 'POST', body });
}

/** Route 17: PUT /config/business-hours/holidays?date= — rename. */
export function renameHoliday(date: string, name: string): Promise<Holiday> {
  return apiRequest<Holiday>(`/config/business-hours/holidays?date=${encodeURIComponent(date)}`, {
    method: 'PUT',
    body: { name },
  });
}

/** Route 18: DELETE /config/business-hours/holidays?date= — remove (204). */
export function deleteHoliday(date: string): Promise<void> {
  return apiRequest<void>(`/config/business-hours/holidays?date=${encodeURIComponent(date)}`, {
    method: 'DELETE',
  });
}

/** Route 19: GET /config/rate-limit — current limits. */
export function getRateLimit(): Promise<RateLimitConfig> {
  return apiRequest<RateLimitConfig>('/config/rate-limit');
}

/** Route 20: PUT /config/rate-limit — admin update (no UI surface; A7 is read-only). */
export function updateRateLimit(body: RateLimitConfig): Promise<RateLimitConfig> {
  return apiRequest<RateLimitConfig>('/config/rate-limit', { method: 'PUT', body });
}

// ---------------------------------------------------------------------------
// Audit (route 21)
// ---------------------------------------------------------------------------

/** Route 21: GET /audit — admin-only, filterable, 50/page default. */
export function listAudit(filters: AuditFilter = {}): Promise<AuditListResponse> {
  const search = new URLSearchParams(
    buildPaginationQuery(filters.page, filters.pageSize ?? 50),
  );
  if (filters.action) {
    search.set('action', filters.action);
  }
  if (filters.userId) {
    search.set('userId', filters.userId);
  }
  if (filters.roomId) {
    search.set('roomId', filters.roomId);
  }
  if (filters.startDate) {
    search.set('startDate', filters.startDate);
  }
  if (filters.endDate) {
    search.set('endDate', filters.endDate);
  }
  const query = search.toString();
  return apiRequest<AuditListResponse>(`/audit${query ? `?${query}` : ''}`);
}

// ---------------------------------------------------------------------------
// Health & metrics (routes 22-23)
// ---------------------------------------------------------------------------

/** Route 22: GET /health — overall probe. */
export function getHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>('/health');
}

/** Route 22: GET /health/live — liveness probe. */
export function getHealthLive(): Promise<{ status: string }> {
  return apiRequest<{ status: string }>('/health/live');
}

/** Route 22: GET /health/ready — readiness probe (SELECT 1, 1 s budget). */
export function getHealthReady(): Promise<{ status: string }> {
  return apiRequest<{ status: string }>('/health/ready');
}

/** Route 23: GET /metrics — Prometheus exposition (text body). */
export function getMetrics(): Promise<string> {
  return apiText('/metrics');
}
