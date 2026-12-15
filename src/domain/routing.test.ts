import { describe, expect, it } from 'vitest';
import { ADMIN_PATH_PREFIX, isAdminPath, isAuthorizedForPath } from './routing';

describe('route guards by role (FR9.3, ASM3)', () => {
  it('detects admin paths', () => {
    expect(isAdminPath('/admin/rooms')).toBe(true);
    expect(isAdminPath(ADMIN_PATH_PREFIX)).toBe(true);
    expect(isAdminPath('/rooms')).toBe(false);
  });

  it('an employee is blocked from /admin/* and redirected with access denied (ASM3)', () => {
    const decision = isAuthorizedForPath('employee', '/admin/rooms');
    expect(decision).toEqual({
      allowed: false,
      redirectTo: '/rooms',
      reason: 'access-denied',
    });
  });

  it('an admin is allowed everywhere under /admin/*', () => {
    expect(isAuthorizedForPath('admin', '/admin/rooms')).toEqual({ allowed: true });
    expect(isAuthorizedForPath('admin', '/admin/settings/holidays')).toEqual({ allowed: true });
  });

  it('an employee may use the employee portal routes', () => {
    expect(isAuthorizedForPath('employee', '/rooms')).toEqual({ allowed: true });
    expect(isAuthorizedForPath('employee', '/bookings')).toEqual({ allowed: true });
  });

  it('a signed-out user is sent to the login screen', () => {
    expect(isAuthorizedForPath(null, '/rooms')).toEqual({
      allowed: false,
      redirectTo: '/login',
      reason: 'sign-in-required',
    });
  });

  it('authenticated users skip the login screens', () => {
    expect(isAuthorizedForPath('employee', '/login')).toEqual({
      allowed: false,
      redirectTo: '/rooms',
    });
    expect(isAuthorizedForPath('admin', '/admin/login')).toEqual({
      allowed: false,
      redirectTo: '/admin/rooms',
    });
  });
});
