/*
 * App — enrutado de la SPA (FR1.3: acceso por rol).
 * /login es pública; las pantallas de empleado exigen sesión; las de
 * administración exigen rol admin (RequireAdmin → "Acceso denegado").
 */
import { Route, Routes, Navigate } from 'react-router-dom';
import { SessionProvider, useSession } from './session/SessionContext';
import { AppShell, RequireAdmin, RequireAuth } from './components/guards';
import { LoginPage } from './screens/login/LoginPage';
import { AvailabilityPage } from './screens/availability/AvailabilityPage';
import { CatalogPage } from './screens/rooms/CatalogPage';
import { RoomDetailPage } from './screens/rooms/RoomDetailPage';
import { ConfirmBookingPage } from './screens/booking/ConfirmBookingPage';
import { MyBookingsPage } from './screens/my-bookings/MyBookingsPage';
import { BookingDetailPage } from './screens/my-bookings/BookingDetailPage';
import { RoomAdminPage } from './screens/admin/rooms/RoomAdminPage';
import { AllBookingsPage } from './screens/admin/bookings/AllBookingsPage';
import { AuditPage } from './screens/admin/audit/AuditPage';
import { BusinessHoursPage } from './screens/admin/config/BusinessHoursPage';
import { HolidaysPage } from './screens/admin/config/HolidaysPage';
import { RateLimitPage } from './screens/admin/config/RateLimitPage';
import { NotFoundPage } from './screens/NotFoundPage';

/** Raíz: redirige según el rol de la sesión activa. */
function HomeRedirect() {
  const { status, user } = useSession();
  if (status === 'authenticated') {
    return <Navigate to={user?.role === 'admin' ? '/admin/rooms' : '/availability'} replace />;
  }
  return <Navigate to="/login" replace />;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/availability" element={<AvailabilityPage />} />
          <Route path="/rooms" element={<CatalogPage />} />
          <Route path="/rooms/:roomId" element={<RoomDetailPage />} />
          <Route path="/book/new" element={<ConfirmBookingPage />} />
          <Route path="/my-bookings" element={<MyBookingsPage />} />
          <Route path="/my-bookings/:bookingId" element={<BookingDetailPage />} />
          <Route element={<RequireAdmin />}>
            <Route path="/admin/rooms" element={<RoomAdminPage />} />
            <Route path="/admin/bookings" element={<AllBookingsPage />} />
            <Route path="/admin/audit" element={<AuditPage />} />
            <Route path="/admin/config/business-hours" element={<BusinessHoursPage />} />
            <Route path="/admin/config/holidays" element={<HolidaysPage />} />
            <Route path="/admin/config/rate-limit" element={<RateLimitPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <AppRoutes />
    </SessionProvider>
  );
}
