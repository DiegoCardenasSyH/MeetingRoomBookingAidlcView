import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, apiRequest, configureApi } from './client';
import { login, listRooms, createBooking } from './endpoints';
import {
  installFetchMock,
  jsonResponse,
  problemResponse,
  type RecordedRequest,
} from '../../tests/fetchMock';
import {
  LOGIN_SUCCESS,
  PROBLEM_400_VALIDATION,
  PROBLEM_401,
  PROBLEM_403,
  PROBLEM_409_CONFLICT,
  PROBLEM_429,
  PROBLEM_503,
  ROOM_LIST_ONE_PAGE,
} from '../../tests/fixtures/api';

describe('api client (RFC 7807 gateway)', () => {
  beforeEach(() => {
    configureApi({ getAccessToken: () => null, onUnauthorized: async () => false });
  });

  it('performs the login call and returns the token pair (FR1.1)', async () => {
    const { calls } = installFetchMock(() => jsonResponse(200, LOGIN_SUCCESS));
    const result = await login({ employeeId: 'EMP-1', password: 'pw' });
    expect(result.accessToken).toBe(LOGIN_SUCCESS.accessToken);
    expect(result.refreshToken).toBe(LOGIN_SUCCESS.refreshToken);
    expect(result.user.role).toBe('employee');
    const call = calls[0] as RecordedRequest;
    expect(call.url).toBe('/api/auth/login');
    expect(call.method).toBe('POST');
    expect(JSON.parse(call.body ?? '{}')).toEqual({ employeeId: 'EMP-1', password: 'pw' });
  });

  it('lists rooms with the clamped pagination query', async () => {
    const { calls } = installFetchMock(() => jsonResponse(200, ROOM_LIST_ONE_PAGE));
    const result = await listRooms(2, 50);
    expect(result.rooms).toHaveLength(2);
    expect(result.total).toBe(2);
    expect((calls[0] as RecordedRequest).url).toBe('/api/rooms?page=2&pageSize=50');
  });

  it('sends the Idempotency-Key header on booking creation (FR4.1)', async () => {
    const { calls } = installFetchMock(() => jsonResponse(201, { bookingId: 'b-1' }));
    const booking = await createBooking(
      { roomId: 'r-1', startTime: '2026-12-15T10:00:00Z', endTime: '2026-12-15T11:00:00Z' },
      'e1b2c3d4-0001-4000-8000-00000000000b',
    );
    expect(booking).toMatchObject({ bookingId: 'b-1' });
    const call = calls[0] as RecordedRequest;
    expect(call.headers?.get('Idempotency-Key')).toBe('e1b2c3d4-0001-4000-8000-00000000000b');
  });

  it('maps 400/403/409/429/503 problem responses to ApiError with extensions', async () => {
    const cases: Array<{ status: number; body: unknown; key: keyof typeof asserts }> = [
      { status: 400, body: PROBLEM_400_VALIDATION, key: 'errors' },
      { status: 403, body: PROBLEM_403, key: 'detail' },
      { status: 409, body: PROBLEM_409_CONFLICT, key: 'suggestions' },
      { status: 429, body: PROBLEM_429, key: 'status' },
      { status: 503, body: PROBLEM_503, key: 'status' },
    ];
    const asserts = {
      errors: (e: ApiError) => expect(e.problem.errors).toHaveLength(2),
      detail: (e: ApiError) => expect(e.problem.detail).toContain('Admin access'),
      suggestions: (e: ApiError) => expect(e.problem.suggestions).toHaveLength(2),
      status: (_e: ApiError) => undefined,
    };
    for (const testCase of cases) {
      installFetchMock(() => problemResponse(testCase.status, testCase.body));
      const error = await apiRequest('whatever').catch((e: unknown) => e);
      expect(error).toBeInstanceOf(ApiError);
      const apiError = error as ApiError;
      expect(apiError.status).toBe(testCase.status);
      asserts[testCase.key](apiError);
    }
  });

  it('attempts one refresh rotation on 401 and retries the request once (FR1.3)', async () => {
    const onUnauthorized = vi.fn(async () => true);
    configureApi({ getAccessToken: () => 'fresh-token', onUnauthorized });
    let callCount = 0;
    const { calls } = installFetchMock(() => {
      callCount += 1;
      if (callCount === 1) {
        return problemResponse(401, PROBLEM_401);
      }
      return jsonResponse(200, { ok: true });
    });
    const result = await apiRequest<{ ok: boolean }>('/rooms');
    expect(result).toEqual({ ok: true });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(2);
    expect((calls[1] as RecordedRequest).headers?.get('Authorization')).toBe('Bearer fresh-token');
  });

  it('propagates the 401 as ApiError when the rotation fails (session logs out)', async () => {
    const onUnauthorized = vi.fn(async () => false);
    configureApi({ getAccessToken: () => 'stale-token', onUnauthorized });
    installFetchMock(() => problemResponse(401, PROBLEM_401));
    const error = await apiRequest('/rooms').catch((e: unknown) => e);
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(401);
  });

  it('never triggers the rotation for /auth paths', async () => {
    const onUnauthorized = vi.fn(async () => true);
    configureApi({ getAccessToken: () => null, onUnauthorized });
    installFetchMock(() => problemResponse(401, PROBLEM_401));
    const error = await apiRequest('/auth/login', { method: 'POST', body: {} }).catch(
      (e: unknown) => e,
    );
    expect(onUnauthorized).not.toHaveBeenCalled();
    expect((error as ApiError).status).toBe(401);
  });

  it('wraps network failures in ApiError status 0 (no silent failure)', async () => {
    installFetchMock(() => {
      throw new TypeError('connection refused');
    });
    const error = await apiRequest('/rooms').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(0);
  });
});
