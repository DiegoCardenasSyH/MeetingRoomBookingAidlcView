/**
 * Calendar domain (FR3.1-FR3.3): 30-minute column generation from the
 * business hours of the visible day, cell-state derivation (Free / Booked /
 * Outside Hours / Current) and alternative slots from API suggestions.
 *
 * All times are UTC at minute precision (API convention); ranges are
 * END-EXCLUSIVE: a booking ending at 10:00 does NOT overlap a slot starting
 * at 10:00 (BR3.x kernel semantics).
 */

import { dayStartUtc, hhmmToMinutes, toMinuteUtc } from './serializers';
import type {
  AvailabilityResult,
  BookingRef,
  BusinessHoursConfig,
  Holiday,
  Room,
  TimeSlotSuggestion,
  WeekdayName,
} from './types';

/** The four approved cell states (mockup E2/E3). */
export type CellState = 'free' | 'booked' | 'outside-hours' | 'current';

export interface TimeSlot {
  start: string;
  end: string;
}

export interface CalendarCell extends TimeSlot {
  state: CellState;
  conflicting?: BookingRef;
}

export interface CalendarRow {
  room: Room;
  cells: CalendarCell[];
}

const UTC_WEEKDAYS: readonly WeekdayName[] = [
  'sunday',
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
];

/**
 * True when the UTC calendar date is a business day (weekday enabled and not
 * a holiday). Used to answer the informative "outside hours" state without
 * calling the API (FR3.2).
 */
export function isBusinessDay(
  config: BusinessHoursConfig,
  dateISO: string,
  holidays: Holiday[],
): boolean {
  const weekday = UTC_WEEKDAYS[dayStartUtc(dateISO).getUTCDay()];
  return config.days.includes(weekday) && !holidays.some((holiday) => holiday.date === dateISO);
}

/**
 * Generates the 30-minute slots of the visible day, intersected with the
 * business-hours window ("porción en horario"). A holiday or a non-business
 * weekday yields ZERO slots (FR3.1: 0-slot informative state).
 */
export function generateDaySlots(
  config: BusinessHoursConfig,
  dateISO: string,
  holidays: Holiday[],
  intervalMinutes = 30,
): TimeSlot[] {
  if (!isBusinessDay(config, dateISO, holidays)) {
    return [];
  }
  const dayStart = dayStartUtc(dateISO);
  const startMinutes = hhmmToMinutes(config.startTime);
  const endMinutes = hhmmToMinutes(config.endTime);
  if (endMinutes <= startMinutes) {
    return [];
  }
  const slots: TimeSlot[] = [];
  for (let minutes = startMinutes; minutes < endMinutes; minutes += intervalMinutes) {
    const slotStart = new Date(dayStart.getTime() + minutes * 60_000);
    const slotEnd = new Date(dayStart.getTime() + Math.min(minutes + intervalMinutes, endMinutes) * 60_000);
    slots.push({ start: toMinuteUtc(slotStart), end: toMinuteUtc(slotEnd) });
  }
  return slots;
}

/**
 * End-exclusive state derivation for one slot:
 * 1. `outside-hours` when the slot is not within business hours;
 * 2. `booked` when any CONFIRMED booking overlaps (end-exclusive);
 * 3. `current` when "now" falls inside a free slot (highlight);
 * 4. `free` otherwise.
 */
export function deriveCellState(params: {
  slotStart: string;
  slotEnd: string;
  bookings: ReadonlyArray<{ startTime: string; endTime: string; status?: string }>;
  now: string;
  withinHours?: boolean;
}): CellState {
  const { slotStart, slotEnd, bookings, now, withinHours = true } = params;
  if (!withinHours) {
    return 'outside-hours';
  }
  const startMs = Date.parse(slotStart);
  const endMs = Date.parse(slotEnd);
  const nowMs = Date.parse(now);
  for (const booking of bookings) {
    if (booking.status === 'cancelled') {
      continue;
    }
    // End-exclusive overlap: [b.start, b.end) ∩ [slot.start, slot.end) ≠ ∅
    if (Date.parse(booking.startTime) < endMs && startMs < Date.parse(booking.endTime)) {
      return 'booked';
    }
  }
  if (nowMs >= startMs && nowMs < endMs) {
    return 'current';
  }
  return 'free';
}

/**
 * Alternative slots offered by the API on a 409 conflict (FR4.3): capped at
 * the documented maximum of 3, with a display label.
 */
export function suggestionsToAlternatives(
  suggestions: readonly TimeSlotSuggestion[] | undefined,
): Array<TimeSlotSuggestion & { label: string }> {
  if (!suggestions) {
    return [];
  }
  return suggestions.slice(0, 3).map((slot) => ({
    ...slot,
    label: `${timeLabel(slot.start)}–${timeLabel(slot.end)}`,
  }));
}

/** '2026-12-15T10:30:00Z' -> '10:30' (UTC display label). */
export function timeLabel(isoMinute: string): string {
  const time = isoMinute.slice(11, 16);
  return time || isoMinute;
}

/**
 * Assembles the day-grid rows from the per-slot availability answers (the
 * E2/E3 data source): one answer per room per slot. A room missing from an
 * answer (deactivated between calls) renders as a non-interactive
 * outside-hours cell instead of inventing availability.
 */
export function buildDayGrid(params: {
  rooms: readonly Room[];
  slots: readonly TimeSlot[];
  /** Slot start -> availability answers for every active room. */
  availabilityBySlot: ReadonlyMap<string, readonly AvailabilityResult[]>;
  now: string;
}): CalendarRow[] {
  const { rooms, slots, availabilityBySlot, now } = params;
  return rooms.map((room) => {
    // Reconstruct the room's busy intervals from the per-slot answers so the
    // single end-exclusive derivation in deriveCellState stays authoritative.
    const busy: Array<{ startTime: string; endTime: string }> = [];
    const cells: CalendarCell[] = slots.map((slot) => {
      const answer = availabilityBySlot.get(slot.start)?.find((a) => a.roomId === room.roomId);
      if (!answer) {
        // Room missing from the fan-out answer (e.g. deactivated between
        // calls): non-interactive outside-hours cell, never fake availability.
        return { ...slot, state: 'outside-hours' as CellState };
      }
      if (!answer.available) {
        const last = busy[busy.length - 1];
        if (last && last.endTime === slot.start) {
          last.endTime = slot.end;
        } else {
          busy.push({ startTime: slot.start, endTime: slot.end });
        }
      }
      const state = deriveCellState({
        slotStart: slot.start,
        slotEnd: slot.end,
        bookings: busy,
        now,
        withinHours: true,
      });
      return {
        ...slot,
        state,
        ...(answer.conflictingBooking ? { conflicting: answer.conflictingBooking } : {}),
      };
    });
    return { room, cells };
  });
}

/** Numeric calendar helpers for the date navigation of E2/E3. */
export function shiftDateISO(dateISO: string, days: number): string {
  const date = dayStartUtc(dateISO);
  date.setUTCDate(date.getUTCDate() + days);
  return toMinuteUtc(date).slice(0, 10);
}

export function todayISO(): string {
  return toMinuteUtc(new Date()).slice(0, 10);
}
