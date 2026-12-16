/*
 * AllBookingsPage — pantalla 7 "Todas las reservas" (FR7).
 * Listado paginado de todas las reservas con cancelación administrativa.
 * Filtro por empleado: la API expone solo IDs (Q2), el filtro consulta
 * GET /bookings?userId=<id> (debounce 400 ms); la columna Empleado muestra
 * el ID. Incluye estados de carga, vacío y error (FR10.2).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { isApiError } from '../../../api/errorTypes';
import type { Booking, BookingListResponse } from '../../../types/api';
import { bookingsApi } from '../../../api/bookings';
import { useBusinessHours } from '../../../hooks/useBusinessHours';
import { useRoomNames } from '../../../hooks/useRoomNames';
import { ErrorAlert, PageState, Toast } from '../../../components/PageState';
import { Pagination } from '../../../components/Pagination';
import { Modal } from '../../../components/Modal';
import { Icon } from '../../../components/Icon';
import { bookingDisplayState, bookingStateBadge } from '../../../components/bookingStatus';
import { formatUtcDateLabel, formatUtcTimeLabel } from '../../../lib/tz';

const PAGE_SIZE = 20;

export function AllBookingsPage() {
  const { config } = useBusinessHours();
  const timeZone = config?.timezone ?? '';
  const { nameFor } = useRoomNames();

  const [page, setPage] = useState(1);
  const [employeeFilter, setEmployeeFilter] = useState('');
  const [appliedFilter, setAppliedFilter] = useState('');
  const [data, setData] = useState<BookingListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [reason, setReason] = useState('');
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(
    async (targetPage: number, userId: string) => {
      setLoading(true);
      setError(null);
      try {
        const result = await bookingsApi.list({
          page: targetPage,
          pageSize: PAGE_SIZE,
          userId: userId || undefined,
        });
        setData(result);
      } catch (err) {
        setError(isApiError(err) ? err.userMessage : 'No se pudo cargar el listado de reservas.');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load(page, appliedFilter);
  }, [load, page, appliedFilter]);

  const onFilterChange = (value: string) => {
    setEmployeeFilter(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(1);
      setAppliedFilter(value.trim());
    }, 400);
  };

  const openCancel = (booking: Booking) => {
    setCancelTarget(booking);
    setReason('');
    setCancelError(null);
  };

  const confirmCancel = async () => {
    if (!cancelTarget) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await bookingsApi.cancel(cancelTarget.bookingId, reason.trim() || undefined);
      setToast('Reserva cancelada.');
      setCancelTarget(null);
      await load(page, appliedFilter);
    } catch (err) {
      setCancelError(isApiError(err) ? err.userMessage : 'No se pudo cancelar la reserva.');
    } finally {
      setCancelling(false);
    }
  };

  const bookings: Booking[] = data?.bookings ?? [];

  return (
    <div className="page-container">
      <header className="page-header page-header-end">
        <div>
          <h1 className="t-headline-lg c-on-surface" style={{ margin: 0 }}>Todas las reservas</h1>
          <p className="t-body-md c-muted" style={{ margin: '4px 0 0' }}>
            Supervisa y cancela reservas de cualquier empleado, incluidas las que están en curso.
          </p>
        </div>
        <label className="field" style={{ width: '100%', maxWidth: 288 }}>
          <span className="field-label-muted">Filtrar por empleado</span>
          <div className="input-with-icon">
            <Icon name="search" size={18} />
            <input
              type="search"
              className="input"
              placeholder="Nombre o ID de empleado"
              value={employeeFilter}
              onChange={(e) => onFilterChange(e.target.value)}
              data-testid="admin-bookings-filter"
            />
          </div>
        </label>
      </header>

      {toast ? <Toast message={toast} testId="admin-bookings-toast" /> : null}

      {loading ? (
        <PageState variant="loading" title="Cargando reservas…" testId="admin-bookings-loading" />
      ) : error ? (
        <ErrorAlert message={error} testId="admin-bookings-error" />
      ) : (
        <>
          <div className="table-wrap">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Empleado</th>
                    <th scope="col">Sala</th>
                    <th scope="col">Fecha</th>
                    <th scope="col">Horario</th>
                    <th scope="col">Estado</th>
                    <th scope="col" className="cell-right">Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="t-body-md cell-muted" style={{ textAlign: 'center', padding: 24 }}>
                        {appliedFilter
                          ? `Sin reservas para el empleado ${appliedFilter}.`
                          : 'No hay reservas registradas.'}
                      </td>
                    </tr>
                  ) : (
                    bookings.map((booking) => {
                      const state = bookingDisplayState(booking);
                      return (
                        <tr key={booking.bookingId} data-testid={`admin-booking-row-${booking.bookingId}`}>
                          <td className="t-label-lg c-on-surface tabular" data-testid={`admin-booking-user-${booking.bookingId}`}>
                            {booking.userId}
                          </td>
                          <td className="t-body-md c-on-surface">{nameFor(booking.roomId)}</td>
                          <td className="t-body-md c-on-surface tabular">
                            {timeZone ? formatUtcDateLabel(booking.startTime, timeZone) : booking.startTime.slice(0, 10)}
                          </td>
                          <td className="t-body-md c-on-surface tabular">
                            {timeZone
                              ? `${formatUtcTimeLabel(booking.startTime, timeZone)} – ${formatUtcTimeLabel(booking.endTime, timeZone)}`
                              : `${booking.startTime.slice(11, 16)} – ${booking.endTime.slice(11, 16)}`}
                          </td>
                          <td>{bookingStateBadge(state)}</td>
                          <td className="cell-right">
                            {booking.status === 'cancelled' ? (
                              <span className="t-body-sm cell-muted">—</span>
                            ) : (
                              <button
                                type="button"
                                className="btn-link btn-link-danger"
                                onClick={() => openCancel(booking)}
                                data-testid={`admin-cancel-${booking.bookingId}`}
                              >
                                Cancelar (Admin)
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination
            page={data?.pagination.page ?? 1}
            pageSize={data?.pagination.pageSize ?? PAGE_SIZE}
            total={data?.pagination.total ?? 0}
            onPageChange={setPage}
            testId="admin-bookings-pagination"
          />
        </>
      )}

      <Modal
        open={cancelTarget !== null}
        onClose={() => setCancelTarget(null)}
        labelledBy="admin-cancel-title"
        title="Cancelación administrativa"
        subtitle="Se registrará en auditoría con tu usuario, incluso si la reserva está en curso."
        testId="admin-cancel-dialog"
        footer={
          <>
            <button type="button" className="btn btn-outline" onClick={() => setCancelTarget(null)} data-testid="admin-cancel-back">
              Volver
            </button>
            <button
              type="button"
              className="btn btn-error"
              onClick={() => void confirmCancel()}
              disabled={cancelling}
              data-testid="admin-cancel-confirm"
            >
              {cancelling ? 'Cancelando…' : 'Confirmar cancelación'}
            </button>
          </>
        }
      >
        {cancelTarget ? (
          <div className="stack-sm">
            <div className="panel" style={{ padding: 12 }}>
              <p className="t-label-md c-on-surface tabular" style={{ margin: 0 }}>
                {cancelTarget.userId} · {nameFor(cancelTarget.roomId)}
              </p>
              <p className="t-body-sm c-muted tabular" style={{ margin: '2px 0 0' }}>
                {timeZone ? formatUtcDateLabel(cancelTarget.startTime, timeZone) : cancelTarget.startTime.slice(0, 10)} ·{' '}
                {timeZone
                  ? `${formatUtcTimeLabel(cancelTarget.startTime, timeZone)} – ${formatUtcTimeLabel(cancelTarget.endTime, timeZone)}`
                  : `${cancelTarget.startTime.slice(11, 16)} – ${cancelTarget.endTime.slice(11, 16)}`}
                {' · '}
                {bookingDisplayState(cancelTarget).label}
              </p>
            </div>
            <label className="field">
              <span className="field-label">Motivo de cancelación (opcional)</span>
              <textarea
                rows={2}
                className="textarea"
                placeholder="Ej. Mantenimiento de equipo audiovisual en la sala"
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                data-testid="admin-cancel-reason"
              />
            </label>
            {cancelError ? (
              <p className="t-body-sm c-error" style={{ margin: 0 }} data-testid="admin-cancel-error">
                {cancelError}
              </p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
