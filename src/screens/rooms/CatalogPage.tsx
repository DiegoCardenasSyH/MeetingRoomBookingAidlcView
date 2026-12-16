/*
 * CatalogPage — pantalla 3 "Catálogo y detalle de sala" (FR2.1).
 * Tabla de salas activas (GET /rooms) + panel lateral de detalle con la
 * sala seleccionada (la primera por defecto) y acceso a disponibilidad.
 * Estados: carga, vacío (sin salas activas) y error (FR10.2).
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Room } from '../../types/api';
import { roomsApi } from '../../api/rooms';
import { isApiError } from '../../api/errorTypes';
import { ErrorAlert, PageState } from '../../components/PageState';
import { Badge } from '../../components/Badge';
import { Icon } from '../../components/Icon';

export function CatalogPage() {
  const navigate = useNavigate();
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    roomsApi
      .list()
      .then((res) => {
        if (cancelled) return;
        setRooms(res.rooms);
        setSelectedId(res.rooms[0]?.roomId ?? null);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(isApiError(err) ? err.userMessage : 'No se pudo cargar el catálogo de salas.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return <PageState variant="loading" title="Cargando salas…" testId="catalog-loading" />;
  }
  if (error) {
    return <ErrorAlert message={error} testId="catalog-error" />;
  }
  if (rooms.length === 0) {
    return (
      <PageState
        variant="empty"
        icon="domain_disabled"
        title="No hay salas activas disponibles"
        text="En este momento no existen salas habilitadas en el catálogo. Contacta al equipo de administración si necesitas habilitar un espacio."
        testId="catalog-empty"
      />
    );
  }

  const selected = rooms.find((room) => room.roomId === selectedId) ?? rooms[0];

  return (
    <div className="split-2-1" data-testid="catalog-view">
      <div className="table-wrap">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th scope="col">Nombre</th>
                <th scope="col">Capacidad</th>
                <th scope="col">Ubicación</th>
                <th scope="col" className="cell-right">Detalle</th>
              </tr>
            </thead>
            <tbody>
              {rooms.map((room) => (
                <tr
                  key={room.roomId}
                  className={room.roomId === selected.roomId ? 'row-selected' : undefined}
                  data-testid={`catalog-row-${room.roomId}`}
                >
                  <td className="t-label-lg c-on-surface">{room.name}</td>
                  <td className="t-body-md c-on-surface tabular">{room.capacity} personas</td>
                  <td className="t-body-md cell-muted">{room.location}</td>
                  <td className="cell-right">
                    <button
                      type="button"
                      className="btn-link"
                      onClick={() => navigate(`/rooms/${room.roomId}`)}
                      data-testid={`catalog-detail-${room.roomId}`}
                    >
                      Ver detalle
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <aside className="panel stack">
        <div className="row-between">
          <span className="t-label-sm c-muted uppercase-label">Detalle de sala</span>
          <Badge variant="success" icon="check_circle" small testId="room-status-active">
            Activa
          </Badge>
        </div>

        <h2 className="t-headline-md c-on-surface" style={{ margin: 0 }} data-testid="room-detail-name">
          {selected.name}
        </h2>

        <dl className="detail-list" style={{ margin: 0 }}>
          <div className="detail-row">
            <dt>
              <Icon name="group" size={16} />
              <span>Capacidad</span>
            </dt>
            <dd className="tabular" data-testid="room-detail-capacity">{selected.capacity} personas</dd>
          </div>
          <div className="detail-row">
            <dt>
              <Icon name="location_on" size={16} />
              <span>Ubicación</span>
            </dt>
            <dd data-testid="room-detail-location">{selected.location}</dd>
          </div>
        </dl>

        <Link
          to="/availability"
          className="btn btn-primary"
          style={{ width: '100%', minHeight: 42, marginTop: 'var(--sp-gutter-xs)' }}
          data-testid="room-availability"
        >
          <Icon name="search" size={18} />
          <span>Consultar disponibilidad</span>
        </Link>
      </aside>
    </div>
  );
}
