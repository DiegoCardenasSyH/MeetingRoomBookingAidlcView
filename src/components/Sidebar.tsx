/*
 * Sidebar — barra lateral de navegación por rol (FR1.3).
 * Empleado: Buscar disponibilidad, Salas, Mis reservas.
 * Administrador: además, la sección de administración (incluidas las dos
 * pantallas de configuración nuevas — decisión Q1).
 * La identidad muestra el nombre y el ID de empleado de la API.
 */
import { NavLink, Link, useNavigate } from 'react-router-dom';
import { useSession } from '../session/SessionContext';
import { Icon } from './Icon';

interface NavEntry {
  to: string;
  icon: string;
  label: string;
  end?: boolean;
}

const EMPLOYEE_NAV: NavEntry[] = [
  { to: '/availability', icon: 'search', label: 'Buscar disponibilidad' },
  { to: '/rooms', icon: 'domain', label: 'Salas', end: true },
  { to: '/my-bookings', icon: 'event_note', label: 'Mis reservas' },
];

const ADMIN_NAV: NavEntry[] = [
  { to: '/admin/rooms', icon: 'domain', label: 'Gestión de salas' },
  { to: '/admin/bookings', icon: 'calendar_month', label: 'Todas las reservas' },
  { to: '/admin/audit', icon: 'history', label: 'Auditoría' },
  { to: '/admin/config/business-hours', icon: 'schedule', label: 'Horario laboral' },
  { to: '/admin/config/holidays', icon: 'event', label: 'Festivos' },
  { to: '/admin/config/rate-limit', icon: 'speed', label: 'Límite de tasa' },
];

function initialsOf(displayName: string): string {
  const parts = displayName.trim().split(/\s+/);
  const first = parts[0]?.charAt(0) ?? '?';
  const second = parts.length > 1 ? parts[parts.length - 1].charAt(0) : '';
  return (first + second).toUpperCase();
}

export function Sidebar() {
  const { user, logout } = useSession();
  const navigate = useNavigate();
  const isAdmin = user?.role === 'admin';

  const handleLogout = () => {
    logout();
    navigate('/login', { replace: true });
  };

  return (
    <aside className="sidebar">
      <div>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <Icon name="meeting_room" size={18} />
          </div>
          <div>
            <p className="brand-title" style={{ margin: 0 }}>Reserva de Salas</p>
            <p className="t-label-sm c-muted" style={{ margin: 0 }}>
              {isAdmin ? 'Administración' : 'Portal de empleado'}
            </p>
          </div>
        </div>

        <nav aria-label="Navegación de empleado" className="sidebar-nav" data-testid="nav-employee">
          {EMPLOYEE_NAV.map((entry) => (
            <NavLink
              key={entry.to}
              to={entry.to}
              end={entry.end}
              className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
            >
              <Icon name={entry.icon} size={18} />
              <span>{entry.label}</span>
            </NavLink>
          ))}
        </nav>

        {isAdmin ? (
          <>
            <hr className="nav-section-divider" />
            <nav aria-label="Navegación de administrador" className="sidebar-nav" data-testid="nav-admin">
              {ADMIN_NAV.map((entry) => (
                <NavLink
                  key={entry.to}
                  to={entry.to}
                  end={false}
                  className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}
                >
                  <Icon name={entry.icon} size={18} />
                  <span>{entry.label}</span>
                </NavLink>
              ))}
            </nav>
          </>
        ) : null}
      </div>

      <div className="sidebar-footer">
        <div className="sidebar-user">
          <div className="avatar">{user ? initialsOf(user.displayName) : '—'}</div>
          <div className="truncate">
            <p className="t-label-md c-on-surface truncate" style={{ margin: 0 }}>
              {user?.displayName ?? '—'}
            </p>
            <p className="t-body-sm c-muted tabular truncate" style={{ margin: 0 }}>
              {user?.employeeId ?? ''}
            </p>
          </div>
        </div>
        <Link to="/login" className="btn-link" onClick={handleLogout} data-testid="logout">
          <Icon name="logout" size={16} />
          <span>Cerrar sesión</span>
        </Link>
      </div>
    </aside>
  );
}
