/**
 * Test fixtures mirroring the literal examples of the backend API
 * documentation (codekb `api-documentation.md`). No real credentials — the
 * tokens below are opaque dummy strings (Construction security rule).
 */

import type {
  AuditEntry,
  AvailabilityResult,
  Booking,
  BusinessHoursConfig,
  Holiday,
  HolidayListResponse,
  ProblemDetails,
  Room,
  RoomListResponse,
  User,
} from '../../src/domain/types';

export const ROOM_SALA_A: Room = {
  roomId: 'a1b2c3d4-0001-4000-8000-000000000001',
  name: 'Sala A',
  capacity: 10,
  location: 'P1',
  status: 'active',
};

export const ROOM_SALA_B: Room = {
  roomId: 'a1b2c3d4-0002-4000-8000-000000000002',
  name: 'Sala B',
  capacity: 4,
  location: 'P2',
  status: 'active',
};

export const EMPLOYEE_USER: User = {
  employeeId: 'EMP-1',
  displayName: 'Ana',
  role: 'employee',
};

export const ADMIN_USER: User = {
  employeeId: 'EMP-9',
  displayName: 'Root',
  role: 'admin',
};

/** Dummy token shapes; never real credentials. */
export const DUMMY_ACCESS_TOKEN = 'dummy-access-token';
export const DUMMY_REFRESH_TOKEN = 'dummy-refresh-token';

export const ROOM_LIST_ONE_PAGE: RoomListResponse = {
  rooms: [ROOM_SALA_A, ROOM_SALA_B],
  page: 1,
  pageSize: 20,
  total: 2,
};

export const BOOKING_CONFIRMED: Booking = {
  bookingId: 'b1b2c3d4-0001-4000-8000-00000000000a',
  roomId: ROOM_SALA_A.roomId,
  userId: 'EMP-1',
  startTime: '2026-12-15T10:00:00Z',
  endTime: '2026-12-15T11:00:00Z',
  status: 'confirmed',
  idempotencyKey: 'e1b2c3d4-0001-4000-8000-00000000000b',
  cancellationReason: null,
  createdAt: '2026-12-14T09:00:00Z',
};

export const BOOKING_CANCELLED: Booking = {
  bookingId: 'b1b2c3d4-0002-4000-8000-00000000000c',
  roomId: ROOM_SALA_B.roomId,
  userId: 'EMP-1',
  startTime: '2026-12-16T14:00:00Z',
  endTime: '2026-12-16T15:00:00Z',
  status: 'cancelled',
  idempotencyKey: 'e1b2c3d4-0002-4000-8000-00000000000d',
  cancellationReason: 'changed plans',
  createdAt: '2026-12-14T10:00:00Z',
};

/** AvailabilityResult per the doc example: conflict + 2 alternatives. */
export const AVAILABILITY_CONFLICT_SALA_A: AvailabilityResult = {
  roomId: ROOM_SALA_A.roomId,
  available: false,
  room: ROOM_SALA_A,
  conflictingBooking: {
    bookingId: BOOKING_CONFIRMED.bookingId,
    roomId: ROOM_SALA_A.roomId,
    startTime: '2026-12-15T10:00:00Z',
    endTime: '2026-12-15T11:00:00Z',
  },
  alternatives: [
    { start: '2026-12-15T11:00:00Z', end: '2026-12-15T12:00:00Z' },
    { start: '2026-12-15T14:00:00Z', end: '2026-12-15T15:00:00Z' },
  ],
};

export const AVAILABILITY_FREE_SALA_B: AvailabilityResult = {
  roomId: ROOM_SALA_B.roomId,
  available: true,
  room: ROOM_SALA_B,
};

/** Default seed: monday-friday 08:00-18:00 UTC. */
export const BUSINESS_HOURS: BusinessHoursConfig = {
  configKey: 'business-hours',
  days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
  startTime: '08:00',
  endTime: '18:00',
  timezone: 'UTC',
};

export const HOLIDAY: Holiday = { date: '2026-12-25', name: 'Christmas' };

export const HOLIDAY_LIST: HolidayListResponse = { holidays: [HOLIDAY] };

export const AUDIT_CREATED: AuditEntry = {
  auditId: 'au1b2c3d4-0001-4000-8000-00000000000a',
  userId: 'EMP-1',
  action: 'BookingCreated',
  roomId: ROOM_SALA_A.roomId,
  startTime: '2026-12-15T10:00:00Z',
  endTime: '2026-12-15T11:00:00Z',
  timestamp: '2026-12-14T09:00:00Z',
  idempotencyKey: BOOKING_CONFIRMED.idempotencyKey,
};

export const AUDIT_CANCELLED: AuditEntry = {
  auditId: 'au1b2c3d4-0002-4000-8000-00000000000b',
  userId: 'EMP-1',
  action: 'BookingCancelled',
  roomId: ROOM_SALA_B.roomId,
  startTime: '2026-12-16T14:00:00Z',
  endTime: '2026-12-16T15:00:00Z',
  timestamp: '2026-12-14T12:00:00Z',
  cancelledBy: 'EMP-1',
  reason: 'changed plans',
};

const PROBLEM_BASE = {
  type: 'https://meeting-room-booking.example.com/errors/generic',
  instance: '/bookings',
};

export const PROBLEM_400_VALIDATION: ProblemDetails = {
  ...PROBLEM_BASE,
  title: 'Bad Request',
  status: 400,
  detail: 'Request body is invalid',
  errors: ['name: Name is required', 'capacity: Number must be greater than or equal to 1'],
};

export const PROBLEM_401: ProblemDetails = {
  ...PROBLEM_BASE,
  title: 'Unauthorized',
  status: 401,
  detail: 'Authentication failed',
};

export const PROBLEM_403: ProblemDetails = {
  ...PROBLEM_BASE,
  title: 'Forbidden',
  status: 403,
  detail: 'Admin access required',
};

export const PROBLEM_404: ProblemDetails = {
  ...PROBLEM_BASE,
  title: 'Not Found',
  status: 404,
  detail: 'Room not found',
};

export const PROBLEM_409_CONFLICT: ProblemDetails = {
  ...PROBLEM_BASE,
  title: 'Conflict',
  status: 409,
  detail: 'Room already booked for this time',
  conflictingBooking: AVAILABILITY_CONFLICT_SALA_A.conflictingBooking,
  suggestions: AVAILABILITY_CONFLICT_SALA_A.alternatives,
};

export const PROBLEM_409_BLOCKED: ProblemDetails = {
  ...PROBLEM_BASE,
  title: 'Conflict',
  status: 409,
  detail: 'Room has bookings that have not ended yet',
  blockingBookings: [
    {
      bookingId: BOOKING_CONFIRMED.bookingId,
      startTime: BOOKING_CONFIRMED.startTime,
      endTime: BOOKING_CONFIRMED.endTime,
    },
  ],
};

export const PROBLEM_429: ProblemDetails = {
  ...PROBLEM_BASE,
  title: 'Too Many Requests',
  status: 429,
  detail: 'Rate limit exceeded. Try again later.',
};

export const PROBLEM_503: ProblemDetails = {
  ...PROBLEM_BASE,
  title: 'Service Unavailable',
  status: 503,
  detail: 'Upstream service did not respond in time',
};

export const LOGIN_SUCCESS = {
  accessToken: DUMMY_ACCESS_TOKEN,
  refreshToken: DUMMY_REFRESH_TOKEN,
  user: EMPLOYEE_USER,
};
