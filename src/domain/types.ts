/**
 * Domain types for the Meeting Room Booking frontend.
 *
 * CON2: every type mirrors the backend contract documented in
 * `aidlc/spaces/default/codekb/meeting-room-booking-app/api-documentation.md`
 * (verified against `repos/meeting-room-booking-app` source). Nothing is
 * invented beyond that document.
 */

// ---------------------------------------------------------------------------
// Auth (routes 1-2)
// ---------------------------------------------------------------------------

/** JWT `role` claim: the two roles the backend issues. */
export type UserRole = 'employee' | 'admin';

/** `user` payload of LoginSuccess. */
export interface User {
  employeeId: string;
  displayName: string;
  role: UserRole;
}

/** 200 response of POST /auth/login and POST /auth/refresh (rotated pair). */
export interface LoginSuccess {
  accessToken: string;
  refreshToken: string;
  user: User;
}

/** POST /auth/login body: at least one identifier + password. */
export interface LoginRequest {
  employeeId?: string;
  email?: string;
  password: string;
}

/** POST /auth/refresh body. */
export interface RefreshRequest {
  refreshToken: string;
}

// ---------------------------------------------------------------------------
// Rooms (routes 3-7)
// ---------------------------------------------------------------------------

export type RoomStatus = 'active' | 'deactivated';

export interface Room {
  roomId: string;
  name: string;
  capacity: number;
  location: string;
  status: RoomStatus;
}

/** GET /rooms response: flat pagination fields (rooms convention). */
export interface RoomListResponse {
  rooms: Room[];
  page: number;
  pageSize: number;
  total: number;
}

/** POST /rooms body (values trimmed server-side; name 1-100, capacity 1-1000, location 1-200). */
export interface RoomCreateInput {
  name: string;
  capacity: number;
  location: string;
}

/** PUT /rooms/{roomId} body: partial update incl. re-activation via `status`. */
export interface RoomUpdateInput {
  name?: string;
  capacity?: number;
  location?: string;
  status?: RoomStatus;
}

/** DELETE /rooms/{roomId} 200 body (soft-delete). */
export interface RoomDeactivationResult {
  roomId: string;
  status: 'deactivated';
}

// ---------------------------------------------------------------------------
// Availability (route 8)
// ---------------------------------------------------------------------------

/** Booking reference embedded in conflict/blocking extensions. */
export interface BookingRef {
  bookingId: string;
  roomId?: string;
  startTime: string;
  endTime: string;
}

/** Suggested free slot (BR3.7): up to 3, nearest first. */
export interface TimeSlotSuggestion {
  start: string;
  end: string;
}

/** One answer per room for the queried UTC window. */
export interface AvailabilityResult {
  roomId: string;
  available: boolean;
  room: Room;
  conflictingBooking?: BookingRef;
  alternatives?: TimeSlotSuggestion[];
}

// ---------------------------------------------------------------------------
// Bookings (routes 9-12)
// ---------------------------------------------------------------------------

export type BookingStatus = 'confirmed' | 'cancelled';

export interface Booking {
  bookingId: string;
  roomId: string;
  userId: string;
  /** ISO-8601 UTC at minute precision (API convention). */
  startTime: string;
  endTime: string;
  status: BookingStatus;
  idempotencyKey: string;
  cancellationReason: string | null;
  createdAt: string;
}

/** GET /bookings response: nested pagination (bookings/audit convention). */
export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
}

export interface BookingListResponse {
  bookings: Booking[];
  pagination: Pagination;
}

/** POST /bookings body (minute-precision UTC start/end). */
export interface BookingCreateInput {
  roomId: string;
  startTime: string;
  endTime: string;
}

// ---------------------------------------------------------------------------
// Configuration (routes 13-20)
// ---------------------------------------------------------------------------

export type WeekdayName =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export interface BusinessHoursConfig {
  configKey: 'business-hours';
  days: WeekdayName[];
  /** 'HH:MM' UTC window; endTime > startTime. */
  startTime: string;
  endTime: string;
  /** IANA timezone identifier. */
  timezone: string;
}

export interface Holiday {
  /** 'YYYY-MM-DD'. */
  date: string;
  name: string;
}

export interface HolidayListResponse {
  holidays: Holiday[];
}

export interface RateLimitConfig {
  configKey: 'rate-limit';
  requestsPerMinute: number;
  windowSeconds: number;
}

// ---------------------------------------------------------------------------
// Audit (route 21)
// ---------------------------------------------------------------------------

export type AuditAction = 'BookingCreated' | 'BookingCancelled';

/**
 * One audit entry. `idempotencyKey` is present only on BookingCreated;
 * `cancelledBy`/`reason` only on BookingCancelled (ASM6 correlation mapping).
 */
export interface AuditEntry {
  auditId: string;
  userId: string;
  action: AuditAction;
  roomId: string;
  startTime: string;
  endTime: string;
  timestamp: string;
  idempotencyKey?: string;
  cancelledBy?: string;
  reason?: string | null;
}

export interface AuditListResponse {
  entries: AuditEntry[];
  pagination: Pagination;
}

export interface AuditFilter {
  action?: AuditAction;
  userId?: string;
  roomId?: string;
  /** ISO date, inclusive bounds. */
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

// ---------------------------------------------------------------------------
// Health & metrics (routes 22-23)
// ---------------------------------------------------------------------------

export interface HealthResponse {
  status: 'ok' | 'degraded';
  checks?: {
    process: string;
    database: string;
  };
}

// ---------------------------------------------------------------------------
// Errors (RFC 7807 ProblemDetails)
// ---------------------------------------------------------------------------

/**
 * RFC 7807 problem + the documented extensions. Verified against the backend
 * error handler: `errors[]` is an array of formatted strings ("path: message")
 * for both the Zod and the room-validation mappings.
 */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  errors?: string[];
  conflictingBooking?: BookingRef;
  suggestions?: TimeSlotSuggestion[];
  blockingBookings?: BookingRef[];
}
