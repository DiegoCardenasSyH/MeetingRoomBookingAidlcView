/*
 * MyBookingsPage — pantalla 5 "Mis reservas" (FR5.1, FR5.2).
 * Lista paginada de las reservas del empleado + panel de detalle con la
 * reserva seleccionada, cancelación con confirmación previa (diálogo) y
 * toast de cancelación. La cancelación repetida es un no-op (la API
 * responde 200); la UI oculta el botón tras la primera cancelación.
 */
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isApiError } from '../../api/errorTypes';
import type { Booking, BookingListResponse } from '../../types/api';
import { bookingsApi } from '../../api/bookings';
import { useBusinessHours } from '../../hooks/useBusinessHours';
import { useRoomNames } from '../../hooks/useRoomNames';
import { ErrorAlert, PageState, Toast } from '../../components/PageState';
import { Pagination } from '../../components/Pagination';
import { Modal } from '../../components/Modal';
import { Icon } from '../../components/Icon';
import {
  bookingDisplayState,
  bookingStateBadge,
  isCancellable,
} from '../../components/bookingStatus';
import {
  formatUtcDateLabel,
  formatUtcTimeLabel,
  formatUtcDateTimeLabel,
} from '../../lib/tz';

const PAGE_SIZE = 20;

export function MyBookingsPage() {
  const navigate = useNavigate();
  const { config } = useBusinessHours();
  const timeZone = config?.timezone ?? '';
  const { nameFor, locationFor } = useRoomNames();

  const [page, setPage] = useState(1);
  const [data, setData] = useState<BookingListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const load = useCallback(
    async (targetPage: number) => {
      setLoading(true);
      setError(null);
      try {
        const result = await bookingsApi.list({ page: targetPage, pageSize: PAGE_SIZE });
        setData(result);
        setSelectedId(result.bookings[0]?.bookingId ?? null);
      } catch (err) {
        setError(isApiError(err) ? err.userMessage : 'No se pudo cargar tus reservas.');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load(page);
  }, [load, page]);

  const bookings: Booking[] = data?.bookings ?? [];
  const selected = bookings.find((b) => b.bookingId === selectedId) ?? bookings[0] ?? null;

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setCancelError(null);
    try {
      // No-op idempotente: una repetición responde 200 sin error (FR5.2).
      const cancelled = await bookingsApi.cancel(cancelTarget.bookingId);
      setToast('Reserva cancelada. El horario quedó disponible nuevamente.');
      setCancelTarget(null);
      setData((prev) =>
        prev
          ? {
              ...prev,
              bookings: prev.bookings.map((b) =>
                b.bookingId === cancelled.bookingId ? cancelled : b,
              ),
            }
          : prev,
      );
    } catch (err) {
      setCancelError(isApiError(err) ? err.userMessage : 'No se pudo cancelar la reserva.');
    } finally {
      setCancelling(false);
    }
  };

  const selectedState = selected ? bookingDisplayState(selected) : null;

  return (
    <div className="page-container">
      <header className="page-header">
        <div>
          <h1 className="t-headline-lg c-on-surface" style={{ margin: 0 }}>Mis reservas</h1>
          <p className="t-body-md c-muted" style={{ margin: '4px 0 0' }}>
            Consulta tus reservas activas, pasadas o canceladas.
          </p>
        </div>
      </header>

      {toast ? <Toast message={toast} testId="cancel-toast" /> : null}

      {loading ? (
        <PageState variant="loading" title="Cargando reservas…" testId="my-bookings-loading" />
      ) : error ? (
        <ErrorAlert message={error} testId="my-bookings-error" />
      ) : bookings.length === 0 ? (
        <PageState
          variant="empty"
          icon="event_available"
          title="Aún no tienes reservas"
          text="Busca una sala disponible para programar tu próxima reunión."
          action={
            <Link to="/availability" className="btn btn-primary" data-testid="empty-search">
              Buscar disponibilidad
            </Link>
          }
          testId="my-bookings-empty"
        />
      ) : (
        <div className="split-2-1">
          <div className="stack-sm">
            <div className="table-wrap">
              <div className="table-scroll">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th scope="col">Sala</th>
                      <th scope="col">Fecha</th>
                      <th scope="col">Horario</th>
                      <th scope="col">Estado</th>
                      <th scope="col" className="cell-right">Acción</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((booking) => {
                      const state = bookingDisplayState(booking);
                      return (
                        <tr
                          key={booking.bookingId}
                          className={booking.bookingId === selected?.bookingId ? 'row-selected' : undefined}
                          data-testid={`my-booking-row-${booking.bookingId}`}
                        >
                          <td className="t-label-lg c-on-surface">{nameFor(booking.roomId)}</td>
                          <td className="t-body-md c-on-surface tabular">
                            {timeZone ? formatUtcDateLabel(booking.startTime, timeZone) : booking.startTime.slice(0, 10)}
                          </td>
                          <td className="t-body-md c-on-surface tabular">
                            {timeZone
                              ? `${formatUtcTimeLabel(booking.startTime, timeZone)} – ${formatUtcTimeLabel(booking.endTime, timeZone)}`
                              : `${booking.startTime.slice(11, 16)} – ${booking.endTime.slice(11, 16)}`}
                          </td>
                          <td>{bookingStateBadge(state, `badge-${booking.bookingId}`)}</td>
                          <td className="cell-right">
                            <button
                              type="button"
                              className="btn-link"
                              onClick={() => navigate(`/my-bookings/${booking.bookingId}`)}
                              data-testid={`my-booking-detail-${booking.bookingId}`}
                            >
                              Ver detalle
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
            <Pagination
              page={data?.pagination.page ?? 1}
              pageSize={data?.pagination.pageSize ?? PAGE_SIZE}
              total={data?.pagination.total ?? 0}
              onPageChange={setPage}
              testId="my-bookings-pagination"
            />
          </div>

          <aside className="panel stack" data-testid="my-booking-panel">
            <div className="row-between">
              <span className="t-label-sm c-muted uppercase-label">Detalle de reserva</span>
              {selectedState ? bookingStateBadge(selectedState, 'panel-status') : null}
            </div>

            <h2 className="t-headline-md c-on-surface" style={{ margin: 0 }} data-testid="panel-room">
              {selected ? nameFor(selected.roomId) : '—'}
            </h2>

            {selected ? (
              <dl className="detail-list" style={{ margin: 0 }}>
                <div className="detail-row">
                  <dt>Ubicación</dt>
                  <dd data-testid="panel-location">{locationFor(selected.roomId) ?? '—'}</dd>
                </div>
                <div className="detail-row">
                  <dt>Fecha</dt>
                  <dd className="tabular" data-testid="panel-date">
                    {timeZone ? formatUtcDateLabel(selected.startTime, timeZone) : selected.startTime.slice(0, 10)}
                  </dd>
                </div>
                <div className="detail-row">
                  <dt>Horario</dt>
                  <dd className="tabular" data-testid="panel-time">
                    {timeZone
                      ? `${formatUtcTimeLabel(selected.startTime, timeZone)} – ${formatUtcTimeLabel(selected.endTime, timeZone)}`
                      : `${selected.startTime.slice(11, 16)} – ${selected.endTime.slice(11, 16)}`}
                  </dd>
                </div>
                <div className="detail-row">
                  <dt>Fecha de creación</dt>
                  <dd className="tabular" data-testid="panel-created">
                    {timeZone ? formatUtcDateTimeLabel(selected.createdAt, timeZone) : selected.createdAt.slice(0, 16).replace('T', ', ')}
                  </dd>
                </div>
              </dl>
            ) : null}

            {selected && isCancellable(selected) ? (
              <button
                type="button"
                className="btn btn-error"
                style={{ width: '100%' }}
                onClick={() => setCancelTarget(selected)}
                data-testid="panel-cancel"
              >
                <Icon name="cancel" size={18} />
                <span>Cancelar reserva</span>
              </button>
            ) : null}

            {selected && selected.status === 'confirmed' && !isCancellable(selected) ? (
              <div className="alert alert-warning" style={{ padding: 12 }} data-testid="panel-started">
                <Icon name="info" size={18} className="c-warning" />
                <span className="t-body-sm">Esta reserva ya comenzó y no se puede cancelar.</span>
              </div>
            ) : null}

            {selected && selected.status === 'cancelled' ? (
              <p className="t-body-sm c-muted" style={{ margin: 0 }} data-testid="panel-cancelled-note">
                Esta reserva fue cancelada
                {selected.cancellationReason ? ` — Motivo: ${selected.cancellationReason}` : ''}.
              </p>
            ) : null}
          </aside>
        </div>
      )}

      <Modal
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        labelledBy="cancel-dialog-title"
        title="¿Cancelar esta reserva?"
        subtitle="Esta acción liberará el horario inmediatamente."
        testId="cancel-dialog"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setCancelTarget(null)} data-testid="cancel-dialog-back">
              Volver
            </button>
            <button
              type="button"
              className="btn btn-error"
              onClick={() => void confirmCancel()}
              disabled={cancelling}
              data-testid="cancel-dialog-confirm"
            >
              {cancelling ? 'Cancelando…' : 'Cancelar reserva'}
            </button>
          </>
        }
      >
        {cancelTarget ? (
          <div>
            <p className="t-body-md c-on-surface" style={{ margin: 0 }}>
              <strong>{nameFor(cancelTarget.roomId)}</strong> ·{' '}
              {timeZone ? formatUtcDateLabel(cancelTarget.startTime, timeZone) : cancelTarget.startTime.slice(0, 10)} ·{' '}
              <span className="tabular">
                {timeZone
                  ? `${formatUtcTimeLabel(cancelTarget.startTime, timeZone)} – ${formatUtcTimeLabel(cancelTarget.endTime, timeZone)}`
                  : `${cancelTarget.startTime.slice(11, 16)} – ${cancelTarget.endTime.slice(11, 16)}`}
              </span>
            </p>
            {cancelError ? (
              <p className="t-body-sm c-error" style={{ margin: '8px 0 0' }} data-testid="cancel-error">
                {cancelError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
