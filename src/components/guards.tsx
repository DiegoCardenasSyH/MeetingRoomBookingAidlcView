/*
 * Shell y guardas de ruta (FR1.3).
 * RequireAuth: exige sesión activa; si está expirada redirige a /login
 * (la pantalla de login muestra el aviso "Sesión expirada").
 * RequireAdmin: bloquea el acceso de empleados a las rutas de administración
 * con el bloque "Acceso denegado" del design system.
 */
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useSession } from '../session/SessionContext';
import { Sidebar } from './Sidebar';
import { Icon } from './Icon';

export function AppShell() {
  return (
    <div className="app-shell">
      <Sidebar />
      <main className="page-main">
        <Outlet />
      </main>
    </div>
  );
}

export function RequireAuth() {
  const { status } = useSession();
  const location = useLocation();
  if (status === 'booting') {
    return (
      <div
        className="state-block"
        style={{ margin: '25vh auto', maxWidth: '28rem', border: 'none' }}
        data-testid="session-loading"
      >
        <Icon name="progress_activity" size={28} className="spinner c-muted" />
      </div>
    );
  }
  if (status !== 'authenticated') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }
  return <Outlet />;
}

export function RequireAdmin() {
  const { user } = useSession();
  if (user?.role !== 'admin') {
    return (
      <div className="page-container">
        <div className="state-block state-block-error" data-testid="access-denied">
          <Icon name="lock" size={32} className="c-error" />
          <h2 className="state-title c-on-error-container" style={{ margin: 0 }}>
            Acceso denegado
          </h2>
          <p className="state-text" style={{ margin: 0, color: 'var(--c-on-error-container)' }}>
            No tienes permiso para consultar esta pantalla de administración.
          </p>
        </div>
      </div>
    );
  }
  return <Outlet />;
}
