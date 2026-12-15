/** Shared helpers for the booking screens (E5/E6): status derivation and labels. */

import type { Booking } from '../domain/types';
import { timeLabel } from '../domain/calendar';

/** E5 status column: Upcoming / Past / Cancelled (mockup E5). */
export function bookingDisplayStatus(
  booking: Booking,
  now: string = new Date().toISOString(),
): 'Cancelled' | 'Upcoming' | 'Past' {
  if (booking.status === 'cancelled') {
    return 'Cancelled';
  }
  return booking.startTime > now ? 'Upcoming' : 'Past';
}

/** '10:00–11:00' time-range label at minute precision. */
export function timeRangeLabel(booking: Booking): string {
  return `${timeLabel(booking.startTime)}–${timeLabel(booking.endTime)}`;
}

/** '2026-12-15' UTC date label of a booking. */
export function bookingDateLabel(booking: Booking): string {
  return booking.startTime.slice(0, 10);
}

/** True when the booking can still be cancelled by its owner (before start). */
export function isCancellableByOwner(booking: Booking, now: string = new Date().toISOString()): boolean {
  return booking.status === 'confirmed' && booking.startTime > now;
}
