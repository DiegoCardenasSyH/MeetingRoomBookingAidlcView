/*
 * Fixtures compartidas de las pruebas de pantallas, coherentes con el
 * contrato del backend y el seed de usuarios (ASM2).
 */
import type {
  AvailabilityEntry,
  Booking,
  BusinessHoursConfig,
  Holiday,
  Room,
} from '../src/types/api';

export const ROOM_ROBLE: Room = {
  roomId: '11111111-1111-4111-8111-111111111111',
  name: 'Sala Roble',
  capacity: 8,
  location: 'Piso 3 · Ala Norte',
  status: 'active',
};

export const ROOM_PINO: Room = {
  roomId: '22222222-2222-4222-8222-222222222222',
  name: 'Sala Pino',
  capacity: 4,
  location: 'Piso 2 · Ala Este',
  status: 'active',
};

export const BUSINESS_HOURS: BusinessHoursConfig = {
  days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'],
  startTime: '08:00',
  endTime: '18:00',
  timezone: 'America/Mexico_City',
};

export const ROOMS_LIST_RESPONSE = {
  rooms: [ROOM_ROBLE, ROOM_PINO],
  page: 1,
  pageSize: 20,
  total: 2,
};

export const FUTURE_BOOKING: Booking = {
  bookingId: 'b-future',
  roomId: ROOM_ROBLE.roomId,
  userId: 'emp-001',
  startTime: '2027-01-15T16:00:00Z',
  endTime: '2027-01-15T17:30:00Z',
  status: 'confirmed',
  idempotencyKey: 'key-future',
  cancellationReason: null,
  createdAt: '2026-12-10T09:42:00Z',
};

export const CANCELLED_BOOKING: Booking = {
  bookingId: 'b-cancelled',
  roomId: ROOM_PINO.roomId,
  userId: 'emp-001',
  startTime: '2026-12-04T15:00:00Z',
  endTime: '2026-12-04T16:00:00Z',
  status: 'cancelled',
  idempotencyKey: 'key-cancelled',
  cancellationReason: 'Ya no necesito la sala',
  createdAt: '2026-12-01T11:05:00Z',
};

export const BOOKINGS_LIST_RESPONSE = (bookings: Booking[]) => ({
  bookings,
  pagination: { page: 1, pageSize: 20, total: bookings.length },
});

export const AVAILABILITY_RESPONSE = (availableRoble: boolean): AvailabilityEntry[] => [
  {
    roomId: ROOM_ROBLE.roomId,
    available: availableRoble,
    room: ROOM_ROBLE,
    ...(availableRoble
      ? {}
      : {
          conflictingBooking: {
            bookingId: 'b-other',
            roomId: ROOM_ROBLE.roomId,
            startTime: '2026-12-14T10:00:00Z',
            endTime: '2026-12-14T11:30:00Z',
          },
          alternatives: [{ start: '2026-12-14T11:30:00Z', end: '2026-12-14T13:00:00Z' }],
        }),
  },
  { roomId: ROOM_PINO.roomId, available: true, room: ROOM_PINO },
];

export const HOLIDAY: Holiday = { date: '2026-12-25', name: 'Navidad' };
