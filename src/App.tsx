import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ToastProvider, useToast } from './components/Toast';
import {
  getUser,
  onSessionChange,
  onSessionExpired,
  restoreSession,
} from './domain/session';
import { isAuthorizedForPath } from './domain/routing';
import type { User } from './domain/types';
import { AccessDeniedFeedback, AdminLayout, EmployeeLayout } from './layouts/Layouts';
import { LoginPage } from './screens/LoginPage';
import { AdminLoginPage } from './screens/admin/AdminLoginPage';
import { RoomsScreen } from './screens/RoomsScreen';
import { MyBookingsPage } from './screens/MyBookingsPage';
import { BookingDetailPage } from './screens/BookingDetailPage';
import { AdminRoomsPage } from './screens/admin/AdminRoomsPage';
import { AdminBookingsPage } from './screens/admin/AdminBookingsPage';
import { AuditPage } from './screens/admin/AuditPage';
import { BusinessHoursPage } from './screens/admin/BusinessHoursPage';
import { HolidaysPage } from './screens/admin/HolidaysPage';
import { RateLimitPage } from './screens/admin/RateLimitPage';

/**
 * Session context mirroring the session module's user state into React
 * (login, restore, forced expiry). Screens consume it via useSessionUser().
 */
const SessionContext = createContext<User | null>(null);

export function useSessionUser(): User | null {
  return useContext(SessionContext);
}

export function SessionProvider({ children }: { children: ReactNode }): JSX.Element {
  const [user, setUser] = useState<User | null>(() => getUser());
  useEffect(() => onSessionChange(() => setUser(getUser())), []);
  const value = useMemo(() => user, [user]);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

/** Role guard (FR9.3): pure decision from domain/routing, redirect when denied. */
function GuardRoute({ children }: { children: ReactNode }): JSX.Element {
  const user = useSessionUser();
  const location = useLocation();
  const decision = isAuthorizedForPath(user?.role ?? null, location.pathname);
  if (decision.allowed) {
    return <>{children}</>;
  }
  return (
    <Navigate
      to={decision.redirectTo ?? '/login'}
      replace
      state={decision.reason ? { reason: decision.reason } : undefined}
    />
  );
}

/** FR1.3: on a failed refresh rotation the app returns to E1 with feedback. */
function SessionExpiryWatcher(): null {
  const { showToast } = useToast();
  const navigate = useNavigate();
  useEffect(
    () =>
      onSessionExpired(() => {
        showToast({ type: 'warning', message: 'Session expired. Please sign in again.' });
        navigate('/login', { replace: true });
      }),
    [navigate, showToast],
  );
  return null;
}

export function AppRoutes(): JSX.Element {
  return (
    <>
      <SessionExpiryWatcher />
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/rooms"
          element={
            <GuardRoute>
              <EmployeeLayout />
            </GuardRoute>
          }
        >
          <Route index element={<><AccessDeniedFeedback /><RoomsScreen /></>} />
          <Route path="availability" element={<><AccessDeniedFeedback /><RoomsScreen /></>} />
        </Route>
        {/* E4: booking modal rendered over the rooms screen */}
        <Route
          path="/bookings/new"
          element={
            <GuardRoute>
              <EmployeeLayout>
                <AccessDeniedFeedback />
                <RoomsScreen withBookingModal />
              </EmployeeLayout>
            </GuardRoute>
          }
        />
        <Route
          path="/bookings"
          element={
            <GuardRoute>
              <EmployeeLayout />
            </GuardRoute>
          }
        >
          <Route index element={<MyBookingsPage />} />
          <Route path=":bookingId" element={<BookingDetailPage />} />
        </Route>
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route
          path="/admin"
          element={
            <GuardRoute>
              <AdminLayout />
            </GuardRoute>
          }
        >
          <Route index element={<Navigate to="/admin/rooms" replace />} />
          <Route path="rooms" element={<AdminRoomsPage />} />
          <Route path="bookings" element={<AdminBookingsPage />} />
          <Route path="audit" element={<AuditPage />} />
          <Route path="settings/business-hours" element={<BusinessHoursPage />} />
          <Route path="settings/holidays" element={<HolidaysPage />} />
          <Route path="settings/rate-limit" element={<RateLimitPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/rooms" replace />} />
      </Routes>
    </>
  );
}

/** FR1.4: the session is restored from localStorage before first paint. */
function SessionGate(): JSX.Element {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    restoreSession()
      .catch(() => null)
      .finally(() => {
        if (alive) {
          setReady(true);
        }
      });
    return () => {
      alive = false;
    };
  }, []);
  if (!ready) {
    return (
      <div data-testid="boot-splash" className="flex min-h-screen items-center justify-center bg-gray-50">
        <p className="text-sm text-secondary">Loading…</p>
      </div>
    );
  }
  return <AppRoutes />;
}

export default function App(): JSX.Element {
  return (
    <BrowserRouter>
      <ToastProvider>
        <SessionProvider>
          <SessionGate />
        </SessionProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
