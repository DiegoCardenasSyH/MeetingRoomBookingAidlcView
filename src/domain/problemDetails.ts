/**
 * RFC 7807 ProblemDetails parsing (FR9.1).
 *
 * Every non-2xx response of the API carries `application/problem+json` with
 * the fields `type`, `title`, `status`, `detail`, `instance` and the
 * documented extensions (`errors[]`, `conflictingBooking`, `suggestions`,
 * `blockingBookings`). The parser tolerates missing or non-object bodies
 * (network-layer failures) by synthesizing a generic problem with the HTTP
 * status, so error handling downstream never depends on the wire format.
 */

import type { BookingRef, ProblemDetails, TimeSlotSuggestion } from './types';

const GENERIC_TYPE = 'about:blank';

/** Best-effort HTTP reason phrase for synthesized problems. */
function reasonPhrase(status: number): string {
  switch (status) {
    case 400:
      return 'Bad Request';
    case 401:
      return 'Unauthorized';
    case 403:
      return 'Forbidden';
    case 404:
      return 'Not Found';
    case 409:
      return 'Conflict';
    case 429:
      return 'Too Many Requests';
    case 503:
      return 'Service Unavailable';
    default:
      return 'Error';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Narrowly validates a booking reference carried by the extensions. */
function parseBookingRef(value: unknown): BookingRef | undefined {
  if (!isRecord(value)) {
    return undefined;
  }
  const ref: BookingRef = {
    bookingId: String(value['bookingId'] ?? ''),
    startTime: String(value['startTime'] ?? ''),
    endTime: String(value['endTime'] ?? ''),
  };
  if (typeof value['roomId'] === 'string') {
    ref.roomId = value['roomId'];
  }
  return ref.bookingId ? ref : undefined;
}

function parseSuggestions(value: unknown): TimeSlotSuggestion[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const suggestions = value
    .filter(isRecord)
    .map((item) => ({ start: String(item['start'] ?? ''), end: String(item['end'] ?? '') }))
    .filter((slot) => slot.start && slot.end);
  return suggestions.length > 0 ? suggestions : undefined;
}

function parseBlockingBookings(value: unknown): BookingRef[] | undefined {
  if (!Array.isArray(value)) {
    return undefined;
  }
  const blocking = value
    .map(parseBookingRef)
    .filter((ref): ref is BookingRef => ref !== undefined);
  return blocking.length > 0 ? blocking : undefined;
}

/**
 * Parses a ProblemDetails body (or synthesizes a generic one when the body is
 * not a problem object) and returns a normalized `ProblemDetails` with the
 * HTTP status as the authoritative `status`.
 */
export function parseProblemDetails(status: number, body: unknown): ProblemDetails {
  if (!isRecord(body)) {
    return {
      type: GENERIC_TYPE,
      title: reasonPhrase(status),
      status,
    };
  }

  const problem: ProblemDetails = {
    type: typeof body['type'] === 'string' ? body['type'] : GENERIC_TYPE,
    title: typeof body['title'] === 'string' ? body['title'] : reasonPhrase(status),
    status,
  };
  if (typeof body['detail'] === 'string') {
    problem.detail = body['detail'];
  }
  if (typeof body['instance'] === 'string') {
    problem.instance = body['instance'];
  }
  if (Array.isArray(body['errors'])) {
    problem.errors = body['errors'].map((item) => String(item));
  }
  const conflict = parseBookingRef(body['conflictingBooking']);
  if (conflict) {
    problem.conflictingBooking = conflict;
  }
  const suggestions = parseSuggestions(body['suggestions']);
  if (suggestions) {
    problem.suggestions = suggestions;
  }
  const blocking = parseBlockingBookings(body['blockingBookings']);
  if (blocking) {
    problem.blockingBookings = blocking;
  }
  return problem;
}
