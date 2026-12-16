/*
 * ConfirmBookingPage — pantalla 4 "Confirmar reserva" (FR4).
 * Recibe roomId + start/end (UTC, minuto) de la búsqueda de disponibilidad.
 * Crea la reserva con POST /bookings e Idempotency-Key única por intento.
 * Presenta: resumen, envío, confirmación, 409 con conflicto + hasta 3 huecos
 * sugeridos (FR4.2) o, sin sugerencias, otras salas disponibles para el mismo
 * rango (consultadas en vivo), y los errores de horario laboral/festivos
 * (FR4.3) sin exponer detalles internos.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { ApiError } from '../../api/errorTypes';
import { isApiError } from '../../api/errorTypes';
import type { Room, AvailabilityEntry } from '../../types/api';
import { roomsApi } from '../../api/rooms';
import { bookingsApi } from '../../api/bookings';
import { availabilityApi } from '../../api/availability';
import { modelBookingConflict, type BookingConflictModel } from '../../lib/conflicts';
import { useBusinessHours } from '../../hooks/useBusinessHours';
import { ErrorAlert } from '../../components/PageState';
import { Icon } from '../../components/Icon';
import {
  formatUtcDateLabel,
  formatUtcTimeLabel,
  gmtOffsetLabel,
  parseUtcIso,
} from '../../lib/tz';

type ConfirmStatus = 'summary' | 'submitting' | 'confirmed' | 'conflict' | 'error';

interface ViewContext {
  roomId: string;
  startIso: string;
  endIso: string;
}

export function ConfirmBookingPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { config } = useBusinessHours();
  const timeZone = config?.timezone ?? '';

  const view: ViewContext | null = (() => {
    const roomId = searchParams.get('roomId');
    const startIso = searchParams.get('start');
    const endIso = searchParams.get('end');
    if (!roomId || !startIso || !endIso || Number.isNaN(Date.parse(startIso)) || Number.isNaN(Date.parse(endIso))) {
      return null;
    }
    return { roomId, startIso, endIso };
  })();

  const [room, setRoom] = useState<Room | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [status, setStatus] = useState<ConfirmStatus>('summary');
  const [conflict, setConflict] = useState<BookingConflictModel | null>(null);
  const [altRooms, setAltRooms] = useState<Room[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmedBooking, setConfirmedBooking] = useState<{ roomId: string; startIso: string; endIso: string } | null>(null);
  // Rango efectivo (cambia al seleccionar una sugerencia).
  const [current, setCurrent] = useState<ViewContext | null>(view);

  useEffect(() => {
    setCurrent(view);
    setRoom(null);
    setRoomError(null);
    setStatus('summary');
    setConflict(null);
    setAltRooms(null);
    setError(null);
    setConfirmedBooking(null);
    if (!view) return;
    let cancelled = false;
    roomsApi
      .get(view.roomId)
      .then((value) => {
        if (!cancelled) setRoom(value);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRoomError(
            isApiError(err) && err.status === 404
              ? 'La sala solicitada no existe o está desactivada.'
              : isApiError(err)
                ? err.userMessage
                : 'No se pudo cargar la sala.',
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [view?.roomId, view?.startIso, view?.endIso]);

  const confirm = useCallback(
    async (target: ViewContext) => {
      if (!target || !room) return;
      setStatus('submitting');
      setError(null);
      setConflict(null);
      setAltRooms(null);
      try {
        const booking = await bookingsApi.create({
          roomId: target.roomId,
          startTime: target.startIso,
          endTime: target.endIso,
        });
        setConfirmedBooking({
          roomId: booking.roomId,
          startIso: booking.startTime,
          endIso: booking.endTime,
        });
        setStatus('confirmed');
      } catch (err) {
        const apiError = err as ApiError;
        if (isApiError(apiError) && apiError.status === 409) {
          setConflict(modelBookingConflict(apiError));
          setCurrent(target);
          setStatus('conflict');
          // Sin sugerencias de horario: consultar otras salas para el mismo rango.
          if (modelBookingConflict(apiError).slots.length === 0) {
            try {
              const availability = await availabilityApi.query({
                start: target.startIso,
                end: target.endIso,
              });
              const available = availability
                .filter((entry: AvailabilityEntry) => entry.available)
                .map((entry) => entry.room);
              setAltRooms(available);
            } catch {
              setAltRooms([]);
            }
          }
        } else if (isApiError(apiError)) {
          setError(apiError.userMessage);
          setStatus('error');
        } else {
          setError('No se pudo confirmar la reserva.');
          setStatus('error');
        }
      }
    },
    [room],
  );

  const selectSuggestion = (startIso: string, endIso: string) => {
    if (!view) return;
    const target: ViewContext = { roomId: view.roomId, startIso, endIso };
    setCurrent(target);
    void confirm(target);
  };

  if (!view || !current) {
    return (
      <div className="page-container-narrow">
        <ErrorAlert
          message="Faltan datos de la reserva. Vuelve a buscar disponibilidad e intenta de nuevo."
          testId="booking-missing-params"
        />
        <Link to="/availability" className="btn btn-primary" style={{ alignSelf: 'flex-start' }} data-testid="booking-back-search">
          Buscar disponibilidad
        </Link>
      </div>
    );
  }

  const roomLabel = room?.name ?? current.roomId;
  const tzSuffix = timeZone ? ` (${gmtOffsetLabel(timeZone)})` : '';
  const dateLabel = timeZone ? formatUtcDateLabel(current.startIso, timeZone) : '';
  const endSameDay = parseUtcIso(current.endIso).getUTCDate() === parseUtcIso(current.startIso).getUTCDate();
  const originalRange = `${formatUtcTimeLabel(view.startIso, timeZone)} – ${formatUtcTimeLabel(view.endIso, timeZone)}`;

  return (
    <div className="page-container-narrow">
      <header className="header-back">
        <Link to="/availability" className="icon-btn" aria-label="Volver a búsqueda" data-testid="booking-back">
          <Icon name="arrow_back" size={20} />
        </Link>
        <div>
          <h1 className="t-headline-lg c-on-surface" style={{ margin: 0 }}>Confirmar reserva</h1>
          <p className="t-body-sm c-muted" style={{ margin: '2px 0 0' }}>
            Revisa los datos antes de confirmar tu espacio.
          </p>
        </div>
      </header>

      {roomError ? <ErrorAlert message={roomError} testId="booking-room-error" /> : null}

      {status === 'confirmed' ? (
        <div className="alert alert-success" role="status" data-testid="booking-confirmed" style={{ flexDirection: 'column', alignItems: 'stretch', padding: 24, gap: 12 }}>
          <div style={{ display: 'flex', gap: 12 }}>
            <Icon name="check_circle" size={24} className="c-success" />
            <div>
              <h2 className="t-title-lg c-on-success-container" style={{ margin: 0 }}>Reserva confirmada</h2>
              <p className="t-body-md c-on-success-container" style={{ margin: '2px 0 0' }}>
                Tu reserva para <strong>{roomLabel}</strong> el {dateLabel} de{' '}
                {confirmedBooking ? formatUtcTimeLabel(confirmedBooking.startIso, timeZone) : ''} a{' '}
                {confirmedBooking ? formatUtcTimeLabel(confirmedBooking.endIso, timeZone) : ''} quedó registrada.
              </p>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <Link to="/my-bookings" className="btn btn-primary" data-testid="confirmed-view-booking">
              Ver mi reserva
            </Link>
            <Link to="/availability" className="btn btn-outline" data-testid="confirmed-new-search">
              Nueva búsqueda
            </Link>
          </div>
        </div>
      ) : null}

      {status === 'conflict' ? (
        <div className="alert alert-error" role="alert" data-testid="booking-conflict">
          <Icon name="event_busy" size={20} className="c-error" />
          <div className="t-body-md c-on-error-container">
            <p className="t-label-lg c-on-error-container" style={{ margin: 0 }}>
              La sala ya está ocupada en ese horario
            </p>
            <p className="t-body-sm" style={{ margin: '2px 0 0' }}>
              Otro usuario confirmó este espacio antes de completar tu solicitud. Tu rango original (
              <span className="tabular t-label-md">{originalRange}</span>) permanece visible abajo.
            </p>
          </div>
        </div>
      ) : null}

      {status === 'error' && error ? <ErrorAlert message={error} testId="booking-error" /> : null}

      <section className="section-card" data-testid="booking-summary">
        <h2 className="t-title-md c-on-surface divider-top" style={{ margin: 0, paddingBottom: 12, borderBottom: '1px solid var(--c-outline-variant)' }}>
          Resumen de la solicitud
        </h2>
        <dl className="summary-grid" style={{ margin: 0 }}>
          <div>
            <dt className="t-label-sm c-muted">Sala</dt>
            <dd className="t-label-lg c-on-surface" style={{ margin: '2px 0 0' }} data-testid="summary-room">
              {roomLabel}
            </dd>
          </div>
          <div>
            <dt className="t-label-sm c-muted">Ubicación</dt>
            <dd className="t-body-md c-on-surface" style={{ margin: '2px 0 0' }} data-testid="summary-location">
              {room?.location ?? '—'}
            </dd>
          </div>
          <div>
            <dt className="t-label-sm c-muted">Fecha</dt>
            <dd className="t-body-md c-on-surface tabular" style={{ margin: '2px 0 0' }} data-testid="summary-date">
              {dateLabel}
            </dd>
          </div>
          <div>
            <dt className="t-label-sm c-muted">Rango horario</dt>
            <dd className="t-label-lg c-on-surface tabular" style={{ margin: '2px 0 0' }} data-testid="summary-time">
              {formatUtcTimeLabel(current.startIso, timeZone)} – {formatUtcTimeLabel(current.endIso, timeZone)}
              {endSameDay ? tzSuffix : ''}
            </dd>
          </div>
        </dl>

        <div className="row-between divider-top" style={{ paddingTop: 'var(--sp-gutter-md)', justifyContent: 'flex-end' }}>
          {status === 'submitting' ? (
            <>
              <button type="button" className="btn btn-outline" disabled data-testid="booking-cancel-submitting">
                Volver
              </button>
              <button type="button" className="btn btn-primary" disabled style={{ cursor: 'wait' }} data-testid="booking-submit">
                <Icon name="progress_activity" size={18} className="spinner" />
                <span>Confirmando reserva…</span>
              </button>
            </>
          ) : (
            <>
              <Link to="/availability" className="btn btn-outline" data-testid="booking-volver">
                Volver
              </Link>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => void confirm(current)}
                disabled={!room || roomError !== null}
                data-testid="booking-submit"
              >
                Confirmar reserva
              </button>
            </>
          )}
        </div>
      </section>

      {status === 'conflict' && conflict && conflict.slots.length > 0 ? (
        <section className="panel stack-sm" data-testid="suggestion-slots">
          <h2 className="t-title-md c-on-surface" style={{ margin: 0 }}>
            Horarios cercanos disponibles en {roomLabel} ({dateLabel})
          </h2>
          <div className="grid cols-3">
            {conflict.slots.map((slot) => (
              <button
                key={`${slot.start}-${slot.end}`}
                type="button"
                className="slot-card"
                onClick={() => selectSuggestion(slot.start, slot.end)}
                data-testid={`suggestion-slot-${slot.start}`}
              >
                <span className="t-label-lg c-on-surface tabular">
                  {timeZone
                    ? `${formatUtcTimeLabel(slot.start, timeZone)} – ${formatUtcTimeLabel(slot.end, timeZone)}`
                    : `${slot.start} – ${slot.end}`}
                </span>
                <span className="t-label-sm c-primary">Seleccionar y reservar</span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {status === 'conflict' && conflict && conflict.slots.length === 0 ? (
        <section className="panel stack-sm" data-testid="suggestion-rooms">
          <h2 className="t-title-md c-on-surface" style={{ margin: 0 }}>
            No hay horarios cercanos en {roomLabel}. Otras salas disponibles de{' '}
            {formatUtcTimeLabel(current.startIso, timeZone)} a {formatUtcTimeLabel(current.endIso, timeZone)}:
          </h2>
          {altRooms === null ? (
            <p className="t-body-md c-muted" style={{ margin: 0 }}>Buscando salas alternativas…</p>
          ) : altRooms.length === 0 ? (
            <p className="t-body-md c-muted" style={{ margin: 0 }}>
              No hay salas alternativas disponibles para ese rango. Prueba con otro horario.
            </p>
          ) : (
            <div className="stack-sm">
              {altRooms.map((alternative) => (
                <div key={alternative.roomId} className="room-alt-row">
                  <div>
                    <p className="t-label-lg c-on-surface" style={{ margin: 0 }}>{alternative.name}</p>
                    <p className="t-body-sm c-muted" style={{ margin: 0 }}>
                      {alternative.capacity} personas · {alternative.location}
                    </p>
                  </div>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() =>
                      navigate(
                        `/book/new?roomId=${encodeURIComponent(alternative.roomId)}&start=${encodeURIComponent(
                          current.startIso,
                        )}&end=${encodeURIComponent(current.endIso)}`,
                      )
                    }
                    data-testid={`alt-room-${alternative.roomId}`}
                  >
                    Reservar esta sala
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
}
