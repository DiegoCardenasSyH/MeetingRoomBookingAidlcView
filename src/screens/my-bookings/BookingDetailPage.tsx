/*
 * BookingDetailPage — detalle de una reserva (FR5.1), con los estados
 * "Acceso denegado" (403: no es propietaria ni admin) y "Reserva no
 * encontrada" (404) del diseño 5, cancelación con confirmación previa y
 * toast de resultado.
 */
import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { isApiError } from '../../api/errorTypes';
import type { Booking } from '../../types/api';
import { bookingsApi } from '../../api/bookings';
import { useBusinessHours } from '../../hooks/useBusinessHours';
import { useRoomNames } from '../../hooks/useRoomNames';
import { ErrorAlert, PageState, Toast } from '../../components/PageState';
import { Modal } from '../../components/Modal';
import { Icon } from '../../components/Icon';
import { bookingDisplayState, bookingStateBadge, isCancellable } from '../../components/bookingStatus';
import {
  formatUtcDateLabel,
  formatUtcTimeLabel,
  formatUtcDateTimeLabel,
} from '../../lib/tz';

type DetailStatus = 'loading' | 'ready' | 'denied' | 'notfound' | 'error';

export function BookingDetailPage() {
  const { bookingId = '' } = useParams();
  const { config } = useBusinessHours();
  const timeZone = config?.timezone ?? '';
  const { nameFor, locationFor } = useRoomNames();

  const [booking, setBooking] = useState<Booking | null>(null);
  const [status, setStatus] = useState<DetailStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setBooking(null);
    setToast(null);
    bookingsApi
      .get(bookingId)
      .then((value) => {
        if (cancelled) return;
        setBooking(value);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (isApiError(err) && err.status === 403) {
          setStatus('denied');
        } else if (isApiError(err) && err.status === 404) {
          setStatus('notfound');
        } else {
          setError(isApiError(err) ? err.userMessage : 'No se pudo cargar la reserva.');
          setStatus('error');
        }
      });
    return () => {
      cancelled = true;
    };
  }, [bookingId]);

  const confirmCancel = async () => {
    if (!booking) return;
    setCancelling(true);
    setCancelError(null);
    try {
      const cancelled = await bookingsApi.cancel(booking.bookingId);
      setBooking(cancelled);
      setToast('Reserva cancelada. El horario quedó disponible nuevamente.');
      setConfirmOpen(false);
    } catch (err) {
      setCancelError(isApiError(err) ? err.userMessage : 'No se pudo cancelar la reserva.');
    } finally {
      setCancelling(false);
    }
  };

  if (status === 'loading') {
    return <PageState variant="loading" title="Cargando reserva…" testId="booking-detail-loading" />;
  }
  if (status === 'denied') {
    return (
      <div className="page-container-narrow">
        <PageState
          variant="error"
          icon="lock"
          title="Acceso denegado"
          text="No tienes permiso para consultar o modificar una reserva que pertenece a otro empleado."
          testId="booking-detail-denied"
        />
        <Link to="/my-bookings" className="btn btn-outline" style={{ alignSelf: 'flex-start' }} data-testid="denied-back">
          Volver a mis reservas
        </Link>
      </div>
    );
  }
  if (status === 'notfound') {
    return (
      <div className="page-container-narrow">
        <PageState
          variant="empty"
          icon="search_off"
          title="Reserva no encontrada"
          text="La reserva solicitada no existe o fue eliminada del sistema."
          testId="booking-detail-notfound"
        />
        <Link to="/my-bookings" className="btn btn-outline" style={{ alignSelf: 'flex-start' }} data-testid="notfound-back">
          Volver a mis reservas
        </Link>
      </div>
    );
  }
  if (status === 'error' && error) {
    return <ErrorAlert message={error} testId="booking-detail-error" />;
  }
  if (!booking) return null;

  const state = bookingDisplayState(booking);

  return (
    <div className="page-container-narrow">
      <header className="header-back">
        <Link to="/my-bookings" className="icon-btn" aria-label="Volver a mis reservas" data-testid="detail-back">
          <Icon name="arrow_back" size={20} />
        </Link>
        <div>
          <h1 className="t-headline-lg c-on-surface" style={{ margin: 0 }}>Detalle de reserva</h1>
          <p className="t-body-sm c-muted tabular" style={{ margin: '2px 0 0' }}>{booking.bookingId}</p>
        </div>
      </header>

      {toast ? <Toast message={toast} testId="detail-toast" /> : null}

      <div className="panel stack">
        <div className="row-between">
          <span className="t-label-sm c-muted uppercase-label">Detalle de reserva</span>
          {bookingStateBadge(state, 'detail-status')}
        </div>

        <h2 className="t-headline-md c-on-surface" style={{ margin: 0 }} data-testid="detail-room">
          {nameFor(booking.roomId)}
        </h2>

        <dl className="detail-list" style={{ margin: 0 }}>
          <div className="detail-row">
            <dt>Ubicación</dt>
            <dd data-testid="detail-location">{locationFor(booking.roomId) ?? '—'}</dd>
          </div>
          <div className="detail-row">
            <dt>Fecha</dt>
            <dd className="tabular" data-testid="detail-date">
              {timeZone ? formatUtcDateLabel(booking.startTime, timeZone) : booking.startTime.slice(0, 10)}
            </dd>
          </div>
          <div className="detail-row">
            <dt>Horario</dt>
            <dd className="tabular" data-testid="detail-time">
              {timeZone
                ? `${formatUtcTimeLabel(booking.startTime, timeZone)} – ${formatUtcTimeLabel(booking.endTime, timeZone)}`
                : `${booking.startTime.slice(11, 16)} – ${booking.endTime.slice(11, 16)}`}
            </dd>
          </div>
          <div className="detail-row">
            <dt>Fecha de creación</dt>
            <dd className="tabular" data-testid="detail-created">
              {timeZone ? formatUtcDateTimeLabel(booking.createdAt, timeZone) : booking.createdAt.slice(0, 16).replace('T', ', ')}
            </dd>
          </div>
          <div className="detail-row">
            <dt>ID de reserva</dt>
            <dd className="tabular" data-testid="detail-id">{booking.bookingId}</dd>
          </div>
        </dl>

        {isCancellable(booking) ? (
          <button
            type="button"
            className="btn btn-error"
            style={{ width: '100%' }}
            onClick={() => setConfirmOpen(true)}
            data-testid="detail-cancel"
          >
            <Icon name="cancel" size={18} />
            <span>Cancelar reserva</span>
          </button>
        ) : null}

        {booking.status === 'confirmed' && !isCancellable(booking) ? (
          <div className="alert alert-warning" style={{ padding: 12 }} data-testid="detail-started">
            <Icon name="info" size={18} className="c-warning" />
            <span className="t-body-sm">Esta reserva ya comenzó y no se puede cancelar.</span>
          </div>
        ) : null}

        {booking.status === 'cancelled' ? (
          <p className="t-body-sm c-muted" style={{ margin: 0 }} data-testid="detail-cancelled-note">
            Esta reserva fue cancelada
            {booking.cancellationReason ? ` — Motivo: ${booking.cancellationReason}` : ''}.
          </p>
        ) : null}
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        labelledBy="detail-cancel-title"
        title="¿Cancelar esta reserva?"
        subtitle="Esta acción liberará el horario inmediatamente."
        testId="detail-cancel-dialog"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setConfirmOpen(false)} data-testid="detail-cancel-back">
              Volver
            </button>
            <button
              type="button"
              className="btn btn-error"
              onClick={() => void confirmCancel()}
              disabled={cancelling}
              data-testid="detail-cancel-confirm"
            >
              {cancelling ? 'Cancelando…' : 'Cancelar reserva'}
            </button>
          </>
        }
      >
        <p className="t-body-md c-on-surface" style={{ margin: 0 }}>
          <strong>{nameFor(booking.roomId)}</strong> ·{' '}
          {timeZone ? formatUtcDateLabel(booking.startTime, timeZone) : booking.startTime.slice(0, 10)} ·{' '}
          <span className="tabular">
            {timeZone
              ? `${formatUtcTimeLabel(booking.startTime, timeZone)} – ${formatUtcTimeLabel(booking.endTime, timeZone)}`
              : `${booking.startTime.slice(11, 16)} – ${booking.endTime.slice(11, 16)}`}
          </span>
        </p>
        {cancelError ? (
          <p className="t-body-sm c-error" style={{ margin: '8px 0 0' }}>{cancelError}</p>
        ) : null}
      </Modal>
    </div>
  );
}
