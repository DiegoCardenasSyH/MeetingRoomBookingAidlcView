import { describe, expect, it } from 'vitest';
import { parseProblemDetails } from './problemDetails';
import {
  PROBLEM_400_VALIDATION,
  PROBLEM_409_BLOCKED,
  PROBLEM_409_CONFLICT,
  PROBLEM_429,
} from '../../tests/fixtures/api';

describe('parseProblemDetails', () => {
  it('parses a 400 with the errors[] extension (formatted strings)', () => {
    const problem = parseProblemDetails(400, { ...PROBLEM_400_VALIDATION });
    expect(problem.status).toBe(400);
    expect(problem.title).toBe('Bad Request');
    expect(problem.errors).toEqual([
      'name: Name is required',
      'capacity: Number must be greater than or equal to 1',
    ]);
  });

  it('parses a 409 with conflictingBooking + suggestions', () => {
    const problem = parseProblemDetails(409, { ...PROBLEM_409_CONFLICT });
    expect(problem.conflictingBooking?.bookingId).toBeTruthy();
    expect(problem.suggestions).toHaveLength(2);
    expect(problem.suggestions?.[0]).toEqual({
      start: '2026-12-15T11:00:00Z',
      end: '2026-12-15T12:00:00Z',
    });
  });

  it('parses a 409 with blockingBookings (room deactivation blocked)', () => {
    const problem = parseProblemDetails(409, { ...PROBLEM_409_BLOCKED });
    expect(problem.blockingBookings).toHaveLength(1);
    expect(problem.blockingBookings?.[0]?.bookingId).toBe(
      'b1b2c3d4-0001-4000-8000-00000000000a',
    );
  });

  it('parses a 429 rate-limit problem', () => {
    const problem = parseProblemDetails(429, { ...PROBLEM_429 });
    expect(problem.status).toBe(429);
    expect(problem.detail).toContain('Rate limit exceeded');
  });

  it('synthesizes a generic problem when the body is not a problem object', () => {
    const problem = parseProblemDetails(503, null);
    expect(problem).toMatchObject({
      type: 'about:blank',
      title: 'Service Unavailable',
      status: 503,
    });
  });

  it('normalizes a mismatched body status with the HTTP status', () => {
    const problem = parseProblemDetails(404, { title: 'Whatever', status: 999 });
    expect(problem.status).toBe(404);
    expect(problem.title).toBe('Whatever');
  });
});
