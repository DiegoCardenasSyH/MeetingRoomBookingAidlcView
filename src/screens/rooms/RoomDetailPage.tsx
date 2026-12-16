/*
 * RoomDetailPage — detalle completo de una sala (FR2.2, GET /rooms/{id}).
 * Incluye el estado "Sala no encontrada" del diseño (404: sala inexistente
 * o desactivada) con "Volver al catálogo".
 */
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import type { Room } from '../../types/api';
import { roomsApi } from '../../api/rooms';
import { isApiError } from '../../api/errorTypes';
import { ErrorAlert, PageState } from '../../components/PageState';
import { Badge } from '../../components/Badge';
import { Icon } from '../../components/Icon';

type DetailStatus = 'loading' | 'ready' | 'notfound' | 'error';

export function RoomDetailPage() {
  const { roomId = '' } = useParams();
  const [room, setRoom] = useState<Room | null>(null);
  const [status, setStatus] = useState<DetailStatus>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    roomsApi
      .get(roomId)
      .then((value) => {
        if (cancelled) return;
        setRoom(value);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isApiError(err) && err.status === 404) {
          setStatus('notfound');
        } else {
          setError(isApiError(err) ? err.userMessage : 'No se pudo cargar la sala.');
          setStatus('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [roomId]);

  if (status === 'loading') {
    return <PageState variant="loading" title="Cargando sala…" testId="room-loading" />;
  }
  if (status === 'notfound') {
    return (
      <PageState
        variant="empty"
        icon="search_off"
        title="Sala no encontrada"
        text="La sala que intentas consultar no existe o fue desactivada por un administrador."
        action={
          <Link to="/rooms" className="btn btn-primary" data-testid="room-back-to-catalog">
            Volver al catálogo
          </Link>
        }
        testId="room-notfound"
      />
    );
  }
  if (status === 'error' && error) {
    return <ErrorAlert message={error} testId="room-error" />;
  }
  if (!room) return null;

  return (
    <div className="page-container-narrow">
      <header className="header-back">
        <Link to="/rooms" className="icon-btn" aria-label="Volver al catálogo" data-testid="room-back">
          <Icon name="arrow_back" size={20} />
        </Link>
        <div>
          <h1 className="t-headline-lg c-on-surface" style={{ margin: 0 }} data-testid="room-title">
            {room.name}
          </h1>
          <p className="t-body-sm c-muted" style={{ margin: '2px 0 0' }}>Detalle de la sala</p>
        </div>
      </header>

      <div className="panel stack">
        <div className="row-between">
          <span className="t-label-sm c-muted uppercase-label">Detalle de sala</span>
          <Badge variant="success" icon="check_circle" small testId="room-status-active">
            Activa
          </Badge>
        </div>

        <dl className="detail-list" style={{ margin: 0 }}>
          <div className="detail-row">
            <dt>
              <Icon name="group" size={16} />
              <span>Capacidad</span>
            </dt>
            <dd className="tabular" data-testid="room-capacity">{room.capacity} personas</dd>
          </div>
          <div className="detail-row">
            <dt>
              <Icon name="location_on" size={16} />
              <span>Ubicación</span>
            </dt>
            <dd data-testid="room-location">{room.location}</dd>
          </div>
          <div className="detail-row">
            <dt>
              <Icon name="tag" size={16} />
              <span>ID de sala</span>
            </dt>
            <dd className="tabular" data-testid="room-id">{room.roomId}</dd>
          </div>
        </dl>

        <Link
          to="/availability"
          className="btn btn-primary"
          style={{ width: '100%', minHeight: 42 }}
          data-testid="room-availability"
        >
          <Icon name="search" size={18} />
          <span>Consultar disponibilidad</span>
        </Link>
      </div>
    </div>
  );
}
