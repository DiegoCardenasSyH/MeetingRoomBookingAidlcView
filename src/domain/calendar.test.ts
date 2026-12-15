import { describe, expect, it } from 'vitest';
import type { AvailabilityResult } from './types';
import {
  AVAILABILITY_CONFLICT_SALA_A,
  AVAILABILITY_FREE_SALA_B,
  BUSINESS_HOURS,
  HOLIDAY,
  HOLIDAY_LIST,
  ROOM_SALA_A,
  ROOM_SALA_B,
} from '../../tests/fixtures/api';
import {
  buildDayGrid,
  deriveCellState,
  generateDaySlots,
  isBusinessDay,
  shiftDateISO,
  suggestionsToAlternatives,
  timeLabel,
  todayISO,
} from './calendar';

describe('generateDaySlots (FR3.1)', () => {
  it('generates 20 half-hour slots for the 08:00-18:00 business window', () => {
    // 2026-12-15 is a Tuesday.
    const slots = generateDaySlots(BUSINESS_HOURS, '2026-12-15', []);
    expect(slots).toHaveLength(20);
    expect(slots[0]).toEqual({ start: '2026-12-15T08:00:00Z', end: '2026-12-15T08:30:00Z' });
    expect(slots[19]).toEqual({ start: '2026-12-15T17:30:00Z', end: '2026-12-15T18:00:00Z' });
  });

  it('yields 0 slots for a non-business weekday', () => {
    // 2026-12-13 is a Sunday; the config enables monday-friday only.
    expect(generateDaySlots(BUSINESS_HOURS, '2026-12-13', [])).toHaveLength(0);
  });

  it('yields 0 slots on a holiday day', () => {
    expect(generateDaySlots(BUSINESS_HOURS, HOLIDAY.date, HOLIDAY_LIST.holidays)).toHaveLength(0);
  });

  it('detects business days vs non-business days (informative state, FR3.2)', () => {
    expect(isBusinessDay(BUSINESS_HOURS, '2026-12-15', [])).toBe(true);
    expect(isBusinessDay(BUSINESS_HOURS, '2026-12-13', [])).toBe(false);
    expect(isBusinessDay(BUSINESS_HOURS, HOLIDAY.date, HOLIDAY_LIST.holidays)).toBe(false);
  });
});

describe('deriveCellState (FR3.1, end-exclusive edges)', () => {
  // "now" chosen outside the tested slot so only the overlap rules decide.
  const NOW = '2026-12-15T09:00:00Z';

  it('a booking ending at 10:00 does NOT overlap the 10:00 slot', () => {
    const state = deriveCellState({
      slotStart: '2026-12-15T10:00:00Z',
      slotEnd: '2026-12-15T10:30:00Z',
      bookings: [{ startTime: '2026-12-15T09:30:00Z', endTime: '2026-12-15T10:00:00Z' }],
      now: NOW,
    });
    expect(state).toBe('free');
  });

  it('a booking still active at 10:00 DOES overlap the 10:00 slot', () => {
    const state = deriveCellState({
      slotStart: '2026-12-15T10:00:00Z',
      slotEnd: '2026-12-15T10:30:00Z',
      bookings: [{ startTime: '2026-12-15T09:00:00Z', endTime: '2026-12-15T10:00:01Z' }],
      now: NOW,
    });
    expect(state).toBe('booked');
  });

  it('cancelled bookings never render as booked', () => {
    const state = deriveCellState({
      slotStart: '2026-12-15T10:00:00Z',
      slotEnd: '2026-12-15T10:30:00Z',
      bookings: [
        {
          startTime: '2026-12-15T10:00:00Z',
          endTime: '2026-12-15T11:00:00Z',
          status: 'cancelled',
        },
      ],
      now: NOW,
    });
    expect(state).toBe('free');
  });

  it('marks the slot containing "now" as current', () => {
    const state = deriveCellState({
      slotStart: '2026-12-15T10:00:00Z',
      slotEnd: '2026-12-15T10:30:00Z',
      bookings: [],
      now: '2026-12-15T10:29:59Z',
    });
    expect(state).toBe('current');
  });

  it('reports outside-hours when the slot is not within business hours', () => {
    const state = deriveCellState({
      slotStart: '2026-12-15T10:00:00Z',
      slotEnd: '2026-12-15T10:30:00Z',
      bookings: [],
      now: NOW,
      withinHours: false,
    });
    expect(state).toBe('outside-hours');
  });
});

describe('buildDayGrid (E2/E3 data assembly)', () => {
  it('maps per-slot availability answers to room rows with cell states', () => {
    const slots = generateDaySlots(BUSINESS_HOURS, '2026-12-15', []).slice(0, 2);
    const availabilityBySlot = new Map<string, AvailabilityResult[]>();
    availabilityBySlot.set(slots[0]!.start, [
      AVAILABILITY_CONFLICT_SALA_A,
      AVAILABILITY_FREE_SALA_B,
    ]);
    availabilityBySlot.set(slots[1]!.start, [
      { roomId: ROOM_SALA_A.roomId, available: true, room: ROOM_SALA_A },
      AVAILABILITY_FREE_SALA_B,
    ]);

    const rows = buildDayGrid({
      rooms: [ROOM_SALA_A, ROOM_SALA_B],
      slots,
      availabilityBySlot,
      now: '2026-12-15T09:00:00Z',
    });

    expect(rows).toHaveLength(2);
    const salaA = rows[0]!;
    expect(salaA.room.name).toBe('Sala A');
    expect(salaA.cells[0]!.state).toBe('booked');
    expect(salaA.cells[0]!.conflicting?.bookingId).toBe(
      AVAILABILITY_CONFLICT_SALA_A.conflictingBooking?.bookingId,
    );
    expect(salaA.cells[1]!.state).toBe('free');
    expect(rows[1]!.cells.every((cell) => cell.state === 'free')).toBe(true);
  });

  it('renders a room missing from the availability answers as non-bookable', () => {
    const slots = generateDaySlots(BUSINESS_HOURS, '2026-12-15', []).slice(0, 1);
    const availabilityBySlot = new Map<string, AvailabilityResult[]>();
    availabilityBySlot.set(slots[0]!.start, [AVAILABILITY_FREE_SALA_B]);
    const rows = buildDayGrid({
      rooms: [ROOM_SALA_A, ROOM_SALA_B],
      slots,
      availabilityBySlot,
      now: '2026-12-15T09:00:00Z',
    });
    expect(rows[0]!.cells[0]!.state).toBe('outside-hours');
  });
});

describe('alternatives and labels (FR4.3)', () => {
  it('caps suggestions at 3 and builds display labels', () => {
    const alternatives = suggestionsToAlternatives([
      { start: '2026-12-15T11:00:00Z', end: '2026-12-15T12:00:00Z' },
      { start: '2026-12-15T14:00:00Z', end: '2026-12-15T15:00:00Z' },
      { start: '2026-12-15T16:00:00Z', end: '2026-12-15T17:00:00Z' },
      { start: '2026-12-15T18:00:00Z', end: '2026-12-15T19:00:00Z' },
    ]);
    expect(alternatives).toHaveLength(3);
    expect(alternatives[0]!.label).toBe('11:00–12:00');
  });

  it('returns no alternatives when the conflict carries none', () => {
    expect(suggestionsToAlternatives(undefined)).toEqual([]);
  });

  it('formats minute labels and shifts ISO dates', () => {
    expect(timeLabel('2026-12-15T10:30:00Z')).toBe('10:30');
    expect(shiftDateISO('2026-12-31', 1)).toBe('2027-01-01');
    expect(shiftDateISO('2026-01-01', -1)).toBe('2025-12-31');
    expect(todayISO()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
