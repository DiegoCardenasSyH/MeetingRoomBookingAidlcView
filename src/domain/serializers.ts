/**
 * Serialization helpers for the API conventions (FR9.1, FR4.1):
 * ISO-8601 UTC timestamps at minute precision and clamped pagination params.
 *
 * Convention (api-documentation.md): request/response timestamps use
 * `YYYY-MM-DDTHH:MM:00(.mmm)Z` — seconds are always zero, i.e. minute
 * precision. Ranges are END-EXCLUSIVE everywhere (BR3.x scheduling kernel).
 */

const MINUTE_MS = 60_000;
const PAGE_SIZE_MIN = 1;
export const PAGE_SIZE_MAX = 100;
export const DEFAULT_PAGE = 1;
export const DEFAULT_PAGE_SIZE = 20;

/** Zero-pads to two digits. */
function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

/**
 * Formats a Date as ISO-8601 UTC at minute precision
 * (e.g. `2026-12-15T10:30:00Z`).
 */
export function toMinuteUtc(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(
    date.getUTCDate(),
  )}T${pad2(date.getUTCHours())}:${pad2(date.getUTCMinutes())}:00Z`;
}

/**
 * Parses an API timestamp into a Date, truncating anything below minute
 * precision (seconds/milliseconds are dropped, never rounded).
 * Invalid input throws — callers decide how to surface it.
 */
export function parseMinuteUtc(value: string): Date {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ISO-8601 timestamp: ${value}`);
  }
  return new Date(Math.floor(date.getTime() / MINUTE_MS) * MINUTE_MS);
}

/** True when the string already carries minute precision (seconds = 00). */
export function isMinutePrecision(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00(\.\d{3})?Z$/.test(value);
}

/** 'YYYY-MM-DD' (UTC calendar date) -> Date at UTC midnight. */
export function dayStartUtc(dateISO: string): Date {
  const date = new Date(`${dateISO}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`Invalid ISO date: ${dateISO}`);
  }
  return date;
}

/** Date -> 'YYYY-MM-DD' UTC calendar date key. */
export function utcDateKey(date: Date): string {
  return `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/** Adds minutes to a Date without sub-minute drift. */
export function addMinutes(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * MINUTE_MS);
}

/** 'HH:MM' -> minutes since midnight. */
export function hhmmToMinutes(hhmm: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm);
  if (!match) {
    throw new Error(`Invalid HH:MM time: ${hhmm}`);
  }
  return Number(match[1]) * 60 + Number(match[2]);
}

/** Minutes since midnight -> 'HH:MM'. */
export function minutesToHHmm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(24 * 60, Math.floor(totalMinutes)));
  return `${pad2(Math.floor(clamped / 60))}:${pad2(clamped % 60)}`;
}

/** Clamps a page size to the API cap (<= 100, >= 1). */
export function clampPageSize(pageSize: number): number {
  return Math.min(PAGE_SIZE_MAX, Math.max(PAGE_SIZE_MIN, Math.floor(pageSize)));
}

/** Clamps a page number to >= 1. */
export function clampPage(page: number): number {
  return Math.max(DEFAULT_PAGE, Math.floor(page));
}

/**
 * Builds the pagination query string with API defaults applied and caps
 * enforced: `page` (>= 1, default 1) and `pageSize` (<= 100, default 20).
 * Returns an empty string when both keep their defaults.
 */
export function buildPaginationQuery(page?: number, pageSize?: number): string {
  const effectivePage = page === undefined ? DEFAULT_PAGE : clampPage(page);
  const effectiveSize = pageSize === undefined ? DEFAULT_PAGE_SIZE : clampPageSize(pageSize);
  const params = new URLSearchParams();
  if (effectivePage !== DEFAULT_PAGE) {
    params.set('page', String(effectivePage));
  }
  if (effectiveSize !== DEFAULT_PAGE_SIZE) {
    params.set('pageSize', String(effectiveSize));
  }
  const query = params.toString();
  return query ? `?${query}` : '';
}
