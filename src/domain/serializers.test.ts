import { describe, expect, it } from 'vitest';
import {
  buildPaginationQuery,
  clampPageSize,
  hhmmToMinutes,
  isMinutePrecision,
  minutesToHHmm,
  parseMinuteUtc,
  toMinuteUtc,
  utcDateKey,
  dayStartUtc,
  addMinutes,
  PAGE_SIZE_MAX,
} from './serializers';

describe('minute-UTC serialization (API convention)', () => {
  it('formats a Date at minute precision with zeroed seconds', () => {
    const date = new Date('2026-12-15T10:30:47.512Z');
    expect(toMinuteUtc(date)).toBe('2026-12-15T10:30:00Z');
  });

  it('parses an API timestamp truncating sub-minute parts', () => {
    const parsed = parseMinuteUtc('2026-12-15T10:30:47.512Z');
    expect(parsed.toISOString()).toBe('2026-12-15T10:30:00.000Z');
  });

  it('round-trips format -> parse without drift', () => {
    const date = new Date('2026-12-15T10:30:00Z');
    expect(parseMinuteUtc(toMinuteUtc(date)).getTime()).toBe(date.getTime());
  });

  it('throws on invalid timestamps (fail fast, no silent NaN)', () => {
    expect(() => parseMinuteUtc('not-a-date')).toThrow();
  });

  it('recognizes minute-precision strings and rejects second-precision ones', () => {
    expect(isMinutePrecision('2026-12-15T10:30:00Z')).toBe(true);
    expect(isMinutePrecision('2026-12-15T10:30:00.000Z')).toBe(true);
    expect(isMinutePrecision('2026-12-15T10:30:47Z')).toBe(false);
  });

  it('builds the UTC date key and day start of an ISO date', () => {
    const day = dayStartUtc('2026-12-15');
    expect(utcDateKey(day)).toBe('2026-12-15');
    expect(day.toISOString()).toBe('2026-12-15T00:00:00.000Z');
    expect(utcDateKey(addMinutes(day, 24 * 60 - 1))).toBe('2026-12-15');
  });
});

describe('HH:MM helpers', () => {
  it('converts HH:MM to minutes and back', () => {
    expect(hhmmToMinutes('08:00')).toBe(480);
    expect(hhmmToMinutes('18:00')).toBe(1080);
    expect(minutesToHHmm(1079)).toBe('17:59');
  });

  it('throws on malformed HH:MM values', () => {
    expect(() => hhmmToMinutes('8:00')).toThrow();
    expect(() => hhmmToMinutes('24:00')).toThrow();
  });
});

describe('pagination query building (page >= 1, pageSize <= 100)', () => {
  it('emits an empty string for API defaults (page 1, pageSize 20)', () => {
    expect(buildPaginationQuery()).toBe('');
    expect(buildPaginationQuery(1, 20)).toBe('');
  });

  it('emits both params when they differ from the defaults', () => {
    expect(buildPaginationQuery(2, 50)).toBe('?page=2&pageSize=50');
  });

  it('clamps pageSize to the 100 cap and page to >= 1', () => {
    expect(clampPageSize(500)).toBe(PAGE_SIZE_MAX);
    expect(clampPageSize(0)).toBe(1);
    // A clamped page of 1 equals the API default and is therefore omitted.
    expect(buildPaginationQuery(0, 500)).toBe(`?pageSize=${PAGE_SIZE_MAX}`);
  });
});
