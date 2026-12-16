/*
 * LoginPage — pantalla 1 "Iniciar sesión" (FR1.1, FR1.2).
 * Reproduce el diseño 1 de ./uiux/ (tarjeta central, alertas de credenciales
 * incorrectas y de sesión expirada con "Volver a ingresar").
 *
 * Notas de porteo diseño→app real:
 * - El selector de estados del prototipo no se implementa: los estados
 *   provienen de la sesión real (credenciales inválidas → 401 de la API;
 *   expiración → renovación fallida, decisión Q3).
 * - Los accesos directos por rol del prototipo se omiten: la sesión solo se
 *   inicia con credenciales reales (FR1.1).
 * - Los valores de ejemplo del prototipo se convierten en placeholders.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useSession, isInvalidCredentialsError } from '../../session/SessionContext';
import { isApiError } from '../../api/errorTypes';
import { Icon } from '../../components/Icon';

export function LoginPage() {
  const { status, user, login, acknowledgeExpiry } = useSession();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [invalid, setInvalid] = useState(false);
  const [genericError, setGenericError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Con sesión activa, /login redirige a la pantalla inicial según el rol.
  useEffect(() => {
    if (status === 'authenticated' && user) {
      navigate(user.role === 'admin' ? '/admin/rooms' : '/availability', { replace: true });
    }
  }, [status, user, navigate]);

  const expired = status === 'expired';

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!identifier.trim() || !password || submitting) return;
    setInvalid(false);
    setGenericError(null);
    setSubmitting(true);
    try {
      await login(identifier, password);
      // La navegación la realiza el efecto de sesión autenticada.
    } catch (error) {
      if (isInvalidCredentialsError(error)) {
        setInvalid(true);
      } else {
        setGenericError(isApiError(error) ? error.userMessage : 'No se pudo iniciar la sesión.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (status === 'authenticated') {
    return <Navigate to={user?.role === 'admin' ? '/admin/rooms' : '/availability'} replace />;
  }

  return (
    <div className="login-layout">
      <main className="login-main">
        <div className="login-card">
          <div className="login-brand">
            <div className="brand-mark brand-mark-lg">
              <Icon name="meeting_room" size={22} />
            </div>
            <div>
              <h1 className="t-headline-md c-on-surface" style={{ margin: 0 }}>Reserva de Salas</h1>
              <p className="t-body-sm c-muted" style={{ margin: 0 }}>Sistema interno corporativo</p>
            </div>
          </div>

          {invalid ? (
            <div className="alert alert-error" role="alert" data-testid="login-invalid">
              <Icon name="error" size={18} className="c-error" />
              <div className="t-body-sm c-on-error-container">
                <p className="t-label-md c-on-error-container" style={{ margin: 0 }}>
                  No pudimos iniciar tu sesión
                </p>
                <p style={{ margin: '2px 0 0' }}>
                  El correo, ID de empleado o la contraseña son incorrectos. Verifica tus datos e
                  inténtalo de nuevo.
                </p>
              </div>
            </div>
          ) : null}

          {genericError ? (
            <div className="alert alert-error" role="alert" data-testid="login-error">
              <Icon name="error" size={18} className="c-error" />
              <div className="t-body-sm c-on-error-container">
                <p className="t-label-md c-on-error-container" style={{ margin: 0 }}>
                  No pudimos iniciar tu sesión
                </p>
                <p style={{ margin: '2px 0 0' }}>{genericError}</p>
              </div>
            </div>
          ) : null}

          {expired ? (
            <div className="alert alert-warning" role="alert" data-testid="session-expired">
              <Icon name="schedule" size={18} className="c-warning" />
              <div className="t-body-sm c-on-warning-container">
                <p className="t-label-md c-on-warning-container" style={{ margin: 0 }}>
                  Tu sesión ha expirado
                </p>
                <p style={{ margin: '2px 0 0' }}>
                  Por seguridad cerramos tu sesión tras un periodo de inactividad.
                </p>
                <button
                  type="button"
                  className="btn-link"
                  style={{ marginTop: 8, color: 'var(--c-primary)' }}
                  onClick={acknowledgeExpiry}
                  data-testid="login-again"
                >
                  <Icon name="login" size={16} />
                  <span>Volver a ingresar</span>
                </button>
              </div>
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="stack" style={{ gap: 'var(--sp-gutter-md)' }}>
            <label className="field">
              <span className="field-label">Correo o ID de empleado</span>
              <input
                type="text"
                className="input"
                placeholder="nombre@empresa.com o EMP-1042"
                autoComplete="username"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                data-testid="login-identifier"
                required
              />
            </label>

            <label className="field">
              <span className="field-label">Contraseña</span>
              <input
                type="password"
                className="input"
                placeholder="••••••••••••"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                data-testid="login-password"
                required
              />
            </label>

            <button
              type="submit"
              className="btn btn-primary"
              style={{ marginTop: 'var(--sp-gutter-xs)', width: '100%', minHeight: 42 }}
              disabled={submitting}
              data-testid="login-submit"
            >
              {submitting ? (
                <>
                  <Icon name="progress_activity" size={18} className="spinner" />
                  <span>Iniciando sesión…</span>
                </>
              ) : (
                <span>Iniciar sesión</span>
              )}
            </button>
          </form>
        </div>
      </main>

      <footer className="footer-note">
        Zona horaria corporativa: America/Mexico_City (GMT-6) · Horario laboral: Lun–Vie, 08:00 – 18:00
      </footer>
    </div>
  );
}
