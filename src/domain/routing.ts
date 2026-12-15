/**
 * Routing guards by role (FR9.3, ASM3): the role comes from `user.role` of
 * the login/session; an employee navigating into `/admin/*` is denied with a
 * redirect and never triggers an API call.
 */

import type { UserRole } from './types';

export const ADMIN_PATH_PREFIX = '/admin';

/** True when the path is admin-only. */
export function isAdminPath(path: string): boolean {
  return path === ADMIN_PATH_PREFIX || path.startsWith(`${ADMIN_PATH_PREFIX}/`);
}

/**
 * Authorization decision for a path:
 * - no user (signed out): only the login screens are reachable;
 * - admin: everything;
 * - employee: everything except `/admin/*`.
 */
export function isAuthorizedForPath(
  role: UserRole | null | undefined,
  path: string,
): { allowed: boolean; redirectTo?: string; reason?: 'sign-in-required' | 'access-denied' } {
  if (!role) {
    const signInAllowed = path === '/login' || path === '/admin/login';
    return signInAllowed
      ? { allowed: true }
      : { allowed: false, redirectTo: '/login', reason: 'sign-in-required' };
  }
  // Authenticated users never need a login screen again.
  if (path === '/login') {
    return { allowed: false, redirectTo: '/rooms' };
  }
  if (path === '/admin/login') {
    return { allowed: false, redirectTo: role === 'admin' ? '/admin/rooms' : '/rooms' };
  }
  if (isAdminPath(path)) {
    if (role !== 'admin') {
      return { allowed: false, redirectTo: '/rooms', reason: 'access-denied' };
    }
    return { allowed: true };
  }
  return { allowed: true };
}
