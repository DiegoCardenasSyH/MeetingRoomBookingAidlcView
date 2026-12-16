/*
 * Modelo de datos del cliente — espejo de los esquemas del backend
 * (fuente: aidlc/spaces/default/codekb/meeting-room-booking-app/api-documentation.md).
 * Todos los timestamps de reserva/disponibilidad son cadenas UTC de precisión
 * de minuto: YYYY-MM-DDTHH:MM:00(.mmm)Z, con intervalos medio-abiertos [start, end).
 */

export type UserRole = 'employee' | 'admin';
export type RoomStatus = 'active' | 'deactivated';
export type BookingStatus = 'confirmed' | 'cancelled';
export type AuditAction = 'BookingCreated' | 'BookingCancelled';
export type Weekday =
  | 'monday'
  | 'tuesday'
  | 'wednesday'
  | 'thursday'
  | 'friday'
  | 'saturday'
  | 'sunday';

export interface User {
  employeeId: string;
  displayName: string;
  role: UserRole;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: User;
}

export interface LoginInput {
  employeeId?: string;
  email?: string;
  password: string;
}

export interface Room {
  roomId: string;
  name: string;
  capacity: number;
  location: string;
  status: RoomStatus;
}

export interface RoomInput {
  name: string;
  capacity: number;
  location: string;
}

export interface RoomUpdateInput {
  name?: string;
  capacity?: number;
  location?: string;
  status?: RoomStatus;
}

export interface RoomListResponse {
  rooms: Room[];
  page: number;
  pageSize: number;
  total: number;
}

export interface RoomDeactivationResponse {
  roomId: string;
  status: 'deactivated';
}

export interface ConflictBookingRef {
  bookingId: string;
  roomId: string;
  startTime: string;
  endTime: string;
}

export interface SlotSuggestion {
  start: string;
  end: string;
}

export interface AvailabilityEntry {
  roomId: string;
  available: boolean;
  room: Room;
  conflictingBooking?: ConflictBookingRef;
  alternatives?: SlotSuggestion[];
}

export interface CreateBookingInput {
  roomId: string;
  startTime: string;
  endTime: string;
}

export interface Booking {
  bookingId: string;
  roomId: string;
  userId: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  idempotencyKey: string;
  cancellationReason: string | null;
  createdAt: string;
}

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
}

export interface BookingListResponse {
  bookings: Booking[];
  pagination: Pagination;
}

export interface BlockingBooking {
  bookingId: string;
  startTime: string;
  endTime: string;
}

export interface BusinessHoursConfig {
  days: Weekday[];
  startTime: string;
  endTime: string;
  timezone: string;
}

export interface BusinessHoursInput {
  days: Weekday[];
  startTime: string;
  endTime: string;
  timezone: string;
}

export interface Holiday {
  date: string;
  name: string;
}

export interface HolidayInput {
  date: string;
  name: string;
}

export interface HolidayListResponse {
  holidays: Holiday[];
}

export interface RateLimitConfig {
  requestsPerMinute: number;
  windowSeconds: number;
}

export interface RateLimitInput {
  requestsPerMinute: number;
  windowSeconds: number;
}

export interface AuditEntry {
  auditId: string;
  userId: string;
  action: AuditAction;
  roomId: string;
  startTime: string;
  endTime: string;
  timestamp: string;
  cancelledBy?: string;
  reason?: string;
  idempotencyKey?: string;
}

export interface AuditQuery {
  action?: AuditAction;
  userId?: string;
  roomId?: string;
  startDate?: string;
  endDate?: string;
  page?: number;
  pageSize?: number;
}

export interface AuditListResponse {
  entries: AuditEntry[];
  pagination: Pagination;
}
