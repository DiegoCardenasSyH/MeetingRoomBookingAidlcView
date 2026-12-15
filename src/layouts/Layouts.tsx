import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useToast } from '../components/Toast';

/**
 * Employee portal layout (mockup E1-E7): top header with brand and the two
 * portal navigation targets. No visible logout control: OQ1 is undecided and
 * stays out of scope (the session module exposes logout programmatically).
 */
export function EmployeeLayout({ children }: { children?: ReactNode }): JSX.Element {
  return (
    <div className="min-h-screen bg-gray-50">
      <header data-testid="employee-header" className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-6">
          <Link to="/rooms" data-testid="brand" className="text-lg font-semibold text-primary">
            Meeting Room Booking
          </Link>
          <nav aria-label="Main navigation" className="flex items-center gap-6 text-sm">
            <NavLink to="/rooms" data-testid="nav-rooms" className="text-secondary hover:text-primary">
              Rooms
            </NavLink>
            <NavLink to="/bookings" data-testid="nav-bookings" className="text-secondary hover:text-primary">
              My Bookings
            </NavLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-7xl px-6 py-6">{children ?? <Outlet />}</main>
    </div>
  );
}

/**
 * Shows the access-denied feedback once when a guard redirected here
 * (FR9.3 / ASM3), then clears the location state.
 */
export function AccessDeniedFeedback(): null {
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const reason = (location.state as { reason?: string } | null)?.reason;
    if (reason === 'access-denied') {
      showToast({ type: 'error', message: 'Access denied' });
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate, showToast]);
  return null;
}

/** Admin dashboard layout (mockup A1-A8): sidebar navigation, distinct look. */
export function AdminLayout({ children }: { children?: ReactNode }): JSX.Element {
  const linkClass = ({ isActive }: { isActive: boolean }): string =>
    `block rounded-md px-3 py-2 text-sm ${isActive ? 'bg-gray-800 text-white' : 'text-gray-300 hover:bg-gray-800'}`;
  const [announced, setAnnounced] = useState<string | null>(null);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    const reason = (location.state as { reason?: string } | null)?.reason;
    if (reason === 'sign-in-required') {
      setAnnounced('Sign in required');
      navigate(location.pathname, { replace: true, state: null });
    }
  }, [location.state, location.pathname, navigate]);
  return (
    <div className="flex min-h-screen bg-gray-50">
      <aside data-testid="admin-sidebar" className="flex w-64 shrink-0 flex-col gap-1 bg-gray-900 p-6">
        <div data-testid="admin-brand" className="mb-6 text-lg font-semibold text-white">
          Admin Dashboard
        </div>
        <NavLink to="/admin/rooms" data-testid="admin-nav-rooms" className={linkClass}>
          Rooms
        </NavLink>
        <NavLink to="/admin/bookings" data-testid="admin-nav-bookings" className={linkClass}>
          Bookings
        </NavLink>
        <NavLink to="/admin/audit" data-testid="admin-nav-audit" className={linkClass}>
          Audit
        </NavLink>
        <div className="mt-4 px-3 text-xs font-semibold uppercase tracking-wide text-gray-500">
          Settings
        </div>
        <NavLink to="/admin/settings/business-hours" data-testid="admin-nav-business-hours" className={linkClass}>
          Business Hours
        </NavLink>
        <NavLink to="/admin/settings/holidays" data-testid="admin-nav-holidays" className={linkClass}>
          Holidays
        </NavLink>
        <NavLink to="/admin/settings/rate-limit" data-testid="admin-nav-rate-limit" className={linkClass}>
          Rate Limit
        </NavLink>
        {announced ? (
          <p role="status" className="mt-4 text-xs text-warning">
            {announced}
          </p>
        ) : null}
      </aside>
      <main className="flex-1 p-8">{children ?? <Outlet />}</main>
    </div>
  );
}
