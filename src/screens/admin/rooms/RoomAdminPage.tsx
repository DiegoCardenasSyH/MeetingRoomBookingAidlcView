/*
 * RoomAdminPage — pantalla 6 "Gestión de salas" (FR6.1, FR6.2).
 * Crear y actualizar salas (modal), desactivar con confirmación previa
 * (409 con reservas no terminadas → bloqueo con la lista de reservas que
 * impiden la desactivación, botón de confirmación oculto).
 * Nota: GET /rooms solo devuelve salas activas — al desactivar, la sala
 * desaparece de la tabla (la API no expone listado de salas inactivas).
 */
import { useCallback, useEffect, useState } from 'react';
import { isApiError } from '../../../api/errorTypes';
import type { Room, RoomListResponse } from '../../../types/api';
import { roomsApi } from '../../../api/rooms';
import { invalidateRoomNames } from '../../../hooks/useRoomNames';
import { useBusinessHours } from '../../../hooks/useBusinessHours';
import { ErrorAlert, PageState, Toast } from '../../../components/PageState';
import { Badge } from '../../../components/Badge';
import { Modal } from '../../../components/Modal';
import { Icon } from '../../../components/Icon';
import {
  formatUtcDateLabel,
  formatUtcTimeLabel,
} from '../../../lib/tz';

type RoomFormMode = 'create' | 'edit';
type DeactivateState =
  | { open: true; room: Room; blocked: boolean; blocking: { startTime: string; endTime: string }[] }
  | { open: false };

export function RoomAdminPage() {
  const { config } = useBusinessHours();
  const timeZone = config?.timezone ?? 'UTC';
  const [data, setData] = useState<RoomListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Modal de crear/editar
  const [formMode, setFormMode] = useState<RoomFormMode | null>(null);
  const [formRoom, setFormRoom] = useState<Room | null>(null);
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('');
  const [location, setLocation] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [nameError, setNameError] = useState(false);
  const [saving, setSaving] = useState(false);

  // Diálogo de desactivación
  const [deactivate, setDeactivate] = useState<DeactivateState>({ open: false });
  const [deactivating, setDeactivating] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await roomsApi.list({ pageSize: 100 });
      setData(result);
    } catch (err) {
      setError(isApiError(err) ? err.userMessage : 'No se pudo cargar el catálogo de salas.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreate = () => {
    setFormMode('create');
    setFormRoom(null);
    setName('');
    setCapacity('');
    setLocation('');
    setFormError(null);
    setNameError(false);
  };

  const openEdit = (room: Room) => {
    setFormMode('edit');
    setFormRoom(room);
    setName(room.name);
    setCapacity(String(room.capacity));
    setLocation(room.location);
    setFormError(null);
    setNameError(false);
  };

  const submitRoom = async () => {
    if (formMode === null) return;
    setSaving(true);
    setFormError(null);
    setNameError(false);
    try {
      const payload = {
        name: name.trim(),
        capacity: Number(capacity),
        location: location.trim(),
      };
      if (formMode === 'create') {
        await roomsApi.create(payload);
        setToast('Sala guardada.');
      } else if (formRoom) {
        await roomsApi.update(formRoom.roomId, payload);
        setToast('Sala guardada.');
      }
      setFormMode(null);
      invalidateRoomNames();
      await load();
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        setNameError(true);
        setFormError('Ya existe una sala con este nombre. Elige uno diferente.');
      } else {
        setFormError(isApiError(err) ? err.userMessage : 'No se pudo guardar la sala.');
      }
    } finally {
      setSaving(false);
    }
  };

  const openDeactivate = (room: Room) => {
    setDeactivate({ open: true, room, blocked: false, blocking: [] });
  };

  const confirmDeactivate = async () => {
    if (deactivate.open === false) return;
    setDeactivating(true);
    try {
      await roomsApi.deactivate(deactivate.room.roomId);
      setToast('Sala desactivada.');
      setDeactivate({ open: false });
      invalidateRoomNames();
      await load();
    } catch (err) {
      if (isApiError(err) && err.status === 409) {
        // Reservas sin terminar: mostrar bloqueo y ocultar la confirmación.
        setDeactivate({
          open: true,
          room: deactivate.room,
          blocked: true,
          blocking: Array.isArray(err.extensions.blockingBookings) ? err.extensions.blockingBookings : [],
        });
      } else {
        setToast(null);
        setError(isApiError(err) ? err.userMessage : 'No se pudo desactivar la sala.');
        setDeactivate({ open: false });
      }
    } finally {
      setDeactivating(false);
    }
  };

  if (loading) {
    return <PageState variant="loading" title="Cargando salas…" testId="admin-rooms-loading" />;
  }
  if (error) {
    return <ErrorAlert message={error} testId="admin-rooms-error" />;
  }

  const rooms: Room[] = data?.rooms ?? [];

  return (
    <div className="page-container">
      <header className="page-header page-header-center">
        <div>
          <h1 className="t-headline-lg c-on-surface" style={{ margin: 0 }}>Gestión de salas</h1>
          <p className="t-body-md c-muted" style={{ margin: '4px 0 0' }}>
            Crea, edita o desactiva salas de reuniones del directorio corporativo.
          </p>
        </div>
        <button type="button" className="btn btn-primary" style={{ minHeight: 40 }} onClick={openCreate} data-testid="admin-rooms-new">
          <Icon name="add" size={18} />
          <span>Nueva sala</span>
        </button>
      </header>

      {toast ? <Toast message={toast} testId="admin-rooms-toast" /> : null}

      {rooms.length === 0 ? (
        <PageState
          variant="empty"
          icon="domain_disabled"
          title="No hay salas activas"
          text="Crea la primera sala del directorio con el botón «Nueva sala»."
          testId="admin-rooms-empty"
        />
      ) : (
        <div className="table-wrap">
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Capacidad</th>
                  <th scope="col">Ubicación</th>
                  <th scope="col">Estado</th>
                  <th scope="col" className="cell-right">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {rooms.map((room) => (
                  <tr key={room.roomId} data-testid={`admin-room-row-${room.roomId}`}>
                    <td className="t-label-lg c-on-surface">{room.name}</td>
                    <td className="t-body-md c-on-surface tabular">{room.capacity} personas</td>
                    <td className="t-body-md cell-muted">{room.location}</td>
                    <td>
                      <Badge variant="success" icon="check_circle" testId={`admin-room-status-${room.roomId}`}>
                        Activa
                      </Badge>
                    </td>
                    <td className="cell-right">
                      <div className="row-actions">
                        <button type="button" className="btn-link" onClick={() => openEdit(room)} data-testid={`admin-room-edit-${room.roomId}`}>
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn-link btn-link-danger"
                          onClick={() => openDeactivate(room)}
                          data-testid={`admin-room-deactivate-${room.roomId}`}
                        >
                          Desactivar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={formMode !== null}
        onClose={() => setFormMode(null)}
        labelledBy="room-modal-title"
        title={formMode === 'edit' ? 'Editar sala' : 'Nueva sala'}
        testId="room-modal"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setFormMode(null)} data-testid="room-modal-cancel">
              Cancelar
            </button>
            <button type="button" className="btn btn-primary" onClick={() => void submitRoom()} disabled={saving} data-testid="room-modal-save">
              {saving ? 'Guardando…' : 'Guardar sala'}
            </button>
          </>
        }
      >
        <div className="stack" style={{ gap: 'var(--sp-gutter-md)' }}>
          <label className="field">
            <span className="field-label">Nombre *</span>
            <input
              type="text"
              className={`input${nameError ? ' input-error' : ''}`}
              placeholder="Ej. Sala Fresno"
              value={name}
              onChange={(e) => setName(e.target.value)}
              data-testid="room-modal-name"
              required
            />
            {nameError && formError ? (
              <span className="field-error">
                <Icon name="error" size={15} />
                <span>{formError}</span>
              </span>
            ) : null}
          </label>
          <label className="field">
            <span className="field-label">Capacidad (personas) *</span>
            <input
              type="number"
              min={1}
              max={1000}
              className="input input-tabular"
              placeholder="Ej. 8"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              data-testid="room-modal-capacity"
              required
            />
          </label>
          <label className="field">
            <span className="field-label">Ubicación *</span>
            <input
              type="text"
              className="input"
              placeholder="Ej. Piso 3 · Ala Norte"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              data-testid="room-modal-location"
              required
            />
          </label>
        </div>
      </Modal>

      <Modal
        open={deactivate.open}
        onClose={() => setDeactivate({ open: false })}
        labelledBy="deactivate-modal-title"
        title="Desactivar sala"
        subtitle={deactivate.open ? deactivate.room.name : undefined}
        testId="deactivate-modal"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setDeactivate({ open: false })} data-testid="deactivate-modal-close">
              Cerrar
            </button>
            {deactivate.open && !deactivate.blocked ? (
              <button
                type="button"
                className="btn btn-error"
                onClick={() => void confirmDeactivate()}
                disabled={deactivating}
                data-testid="deactivate-modal-confirm"
              >
                {deactivating ? 'Desactivando…' : 'Desactivar sala'}
              </button>
            ) : null}
          </>
        }
      >
        <div className="stack-sm">
          <p className="t-body-md c-on-surface" style={{ margin: 0 }}>
            Al desactivar esta sala dejará de aparecer en búsquedas y nuevas reservas, pero{' '}
            <strong>se conservará todo el historial</strong> de reservas pasadas y auditoría.
          </p>
          {deactivate.open && deactivate.blocked ? (
            <div className="alert alert-error" style={{ flexDirection: 'column', alignItems: 'stretch' }} data-testid="deactivate-blocked">
              <p className="t-label-md c-on-error-container" style={{ margin: 0, display: 'flex', gap: 6, alignItems: 'center' }}>
                <Icon name="block" size={18} className="c-error" />
                <span>No se puede desactivar mientras existan reservas activas o futuras:</span>
              </p>
              <ul className="t-body-sm c-on-error-container tabular" style={{ margin: 0, paddingLeft: 20 }}>
                {deactivate.blocking.map((b) => (
                  <li key={b.startTime}>
                    {formatUtcDateLabel(b.startTime, timeZone)} · {formatUtcTimeLabel(b.startTime, timeZone)} –{' '}
                    {formatUtcTimeLabel(b.endTime, timeZone)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>
      </Modal>
    </div>
  );
}
