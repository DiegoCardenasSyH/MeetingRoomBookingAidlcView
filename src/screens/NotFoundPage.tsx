/*
 * NotFound — página no encontrada con el estilo del design system.
 */
import { Link, useLocation } from 'react-router-dom';
import { PageState } from '../components/PageState';

export function NotFoundPage() {
  const location = useLocation();
  return (
    <div className="page-container-narrow">
      <PageState
        variant="empty"
        icon="search_off"
        title="Página no encontrada"
        text={`La ruta ${location.pathname} no existe en esta aplicación.`}
        action={
          <Link to="/" className="btn btn-primary" data-testid="notfound-home">
            Ir al inicio
          </Link>
        }
        testId="notfound"
      />
    </div>
  );
}
