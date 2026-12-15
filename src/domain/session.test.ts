import { beforeEach, describe, expect, it } from 'vitest';
import { installFetchMock, jsonResponse, problemResponse } from '../../tests/fetchMock';
import {
  ADMIN_USER,
  DUMMY_ACCESS_TOKEN,
  DUMMY_REFRESH_TOKEN,
  EMPLOYEE_USER,
  LOGIN_SUCCESS,
} from '../../tests/fixtures/api';
import {
  STORAGE_KEYS,
  getAccessToken,
  getUser,
  handleUnauthorized,
  login,
  logout,
  restoreSession,
} from './session';

describe('session store (Q3: access in memory, refresh in localStorage)', () => {
  beforeEach(() => {
    logout();
  });

  it('login stores the token pair per Q3 and exposes the user (FR1.1)', async () => {
    installFetchMock(() => jsonResponse(200, LOGIN_SUCCESS));
    const user = await login('EMP-1', 'pw');
    expect(user).toEqual(EMPLOYEE_USER);
    // Access token lives in memory only...
    expect(getAccessToken()).toBe(DUMMY_ACCESS_TOKEN);
    // ...and is NOT persisted under the app keys.
    expect(window.localStorage.getItem(STORAGE_KEYS.accessToken)).toBeNull();
    // Refresh token is persisted under the documented app key.
    expect(window.localStorage.getItem(STORAGE_KEYS.refreshToken)).toBe(DUMMY_REFRESH_TOKEN);
    expect(getUser()).toEqual(EMPLOYEE_USER);
  });

  it('login sends an email-shaped identifier as email, otherwise as employeeId', async () => {
    const { calls } = installFetchMock(() => jsonResponse(200, LOGIN_SUCCESS));
    await login('ana@example.com', 'pw');
    expect(JSON.parse((calls[0] as { body: string }).body ?? '{}')).toEqual({
      email: 'ana@example.com',
      password: 'pw',
    });
    await login('EMP-1', 'pw');
    expect(JSON.parse((calls[1] as { body: string }).body ?? '{}')).toEqual({
      employeeId: 'EMP-1',
      password: 'pw',
    });
  });

  it('restoreSession rotates the refresh token on boot (FR1.4)', async () => {
    window.localStorage.setItem(STORAGE_KEYS.refreshToken, DUMMY_REFRESH_TOKEN);
    const { calls } = installFetchMock(() =>
      jsonResponse(200, {
        ...LOGIN_SUCCESS,
        accessToken: 'rotated-access',
        refreshToken: 'rotated-refresh',
      }),
    );
    const user = await restoreSession();
    expect(user).toEqual(EMPLOYEE_USER);
    expect(getAccessToken()).toBe('rotated-access');
    expect(window.localStorage.getItem(STORAGE_KEYS.refreshToken)).toBe('rotated-refresh');
    expect((calls[0] as { url: string }).url).toBe('/api/auth/refresh');
  });

  it('restoreSession resolves null and stays signed out when there is no token', async () => {
    const { calls } = installFetchMock(() => jsonResponse(200, LOGIN_SUCCESS));
    await expect(restoreSession()).resolves.toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('handleUnauthorized performs the single rotation and returns true to retry (FR1.3)', async () => {
    window.localStorage.setItem(STORAGE_KEYS.refreshToken, DUMMY_REFRESH_TOKEN);
    const { calls } = installFetchMock(() =>
      jsonResponse(200, {
        ...LOGIN_SUCCESS,
        accessToken: 'rotated-access',
        refreshToken: 'rotated-refresh',
      }),
    );
    await expect(handleUnauthorized()).resolves.toBe(true);
    expect(calls).toHaveLength(1);
    expect(getAccessToken()).toBe('rotated-access');
  });

  it('a failed rotation destroys the whole session before E1 (FR1.5, NFR2.4)', async () => {
    window.localStorage.setItem(STORAGE_KEYS.refreshToken, DUMMY_REFRESH_TOKEN);
    installFetchMock(() => problemResponse(401, { title: 'Unauthorized', status: 401 }));
    await expect(handleUnauthorized()).resolves.toBe(false);
    expect(getAccessToken()).toBeNull();
    expect(getUser()).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEYS.refreshToken)).toBeNull();
  });

  it('logout clears memory and storage (programmatic logout, FR1.5)', async () => {
    installFetchMock(() => jsonResponse(200, LOGIN_SUCCESS));
    await login('EMP-1', 'pw');
    logout();
    expect(getAccessToken()).toBeNull();
    expect(getUser()).toBeNull();
    expect(window.localStorage.getItem(STORAGE_KEYS.refreshToken)).toBeNull();
  });

  it('refreshSession false without a stored token, without any API call', async () => {
    const { calls } = installFetchMock(() => jsonResponse(200, LOGIN_SUCCESS));
    await expect(handleUnauthorized()).resolves.toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('admin login yields the admin role used by the route guards (FR9.3)', async () => {
    installFetchMock(() => jsonResponse(200, { ...LOGIN_SUCCESS, user: ADMIN_USER }));
    const user = await login('EMP-9', 'pw');
    expect(user.role).toBe('admin');
  });
});
