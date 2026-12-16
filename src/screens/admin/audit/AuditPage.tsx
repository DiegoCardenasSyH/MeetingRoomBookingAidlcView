/*
 * AuditPage — pantalla 8 "Auditoría de reservas" (FR8.1).
 * Pista paginada (50 registros por página) y filtrable por acción y por
 * empleado (ID, según Q2). Usuario: `cancelledBy` en cancelaciones (quién
 * canceló), `userId` en creaciones. Motivo: el texto de la API o
 * "Sin motivo registrado" en cancelaciones; "—" en creaciones.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { isApiError } from '../../../api/errorTypes';
import type { AuditAction, AuditEntry, AuditListResponse } from '../../../types/api';
import { auditApi } from '../../../api/audit';
import { useBusinessHours } from '../../../hooks/useBusinessHours';
import { useRoomNames } from '../../../hooks/useRoomNames';
import { ErrorAlert, PageState } from '../../../components/PageState';
import { Badge } from '../../../components/Badge';
import { Pagination } from '../../../components/Pagination';
import { Icon } from '../../../components/Icon';
import { formatUtcDateTimeLabel, formatUtcDateLabel, formatUtcTimeLabel } from '../../../lib/tz';

const PAGE_SIZE = 50;

export function AuditPage() {
  const { config } = useBusinessHours();
  const timeZone = config?.timezone ?? '';
  const { nameFor } = useRoomNames();

  const [page, setPage] = useState(1);
  const [action, setAction] = useState<'' | AuditAction>('');
  const [userId, setUserId] = useState('');
  const [applied, setApplied] = useState<{ action: '' | AuditAction; userId: string }>({ action: '', userId: '' });
  const [data, setData] = useState<AuditListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const load = useCallback(
    async (
      targetPage: number,
      filters: { action: '' | AuditAction; userId: string },
    ) => {
      setLoading(true);
      setError(null);
      try {
        const result = await auditApi.list({
          page: targetPage,
          pageSize: PAGE_SIZE,
          action: filters.action || undefined,
          userId: filters.userId || undefined,
        });
        setData(result);
      } catch (err) {
        setError(isApiError(err) ? err.userMessage : 'No se pudo cargar la auditoría.');
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void load(page, applied);
  }, [load, page, applied]);

  const onUserIdChange = (value: string) => {
    setUserId(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setPage(1);
      setApplied((prev) => ({ ...prev, userId: value.trim() }));
    }, 400);
  };

  const onActionChange = (value: '' | AuditAction) => {
    setAction(value);
    setPage(1);
    setApplied((prev) => ({ ...prev, action: value }));
  };

  const entries: AuditEntry[] = data?.entries ?? [];

  return (
    <div className="page-container">
      <header className="page-header page-header-end">
        <div>
          <h1 className="t-headline-lg c-on-surface" style={{ margin: 0 }}>Auditoría de reservas</h1>
          <p className="t-body-md c-muted" style={{ margin: '4px 0 0' }}>
            Registro cronológico de creaciones y cancelaciones (50 registros por página).
          </p>
        </div>
        <span className="t-label-sm c-muted tabular panel" style={{ padding: '6px 12px' }}>
          50 registros por página
        </span>
      </header>

      <div className="filter-bar" data-testid="audit-filter-bar">
        <label className="field">
          <span className="field-label-muted">Filtrar por acción</span>
          <select
            className="select"
            style={{ minWidth: 180 }}
            value={action}
            onChange={(e) => onActionChange(e.target.value as '' | AuditAction)}
            data-testid="audit-filter-action"
          >
            <option value="">Todas las acciones</option>
            <option value="BookingCreated">Creación</option>
            <option value="BookingCancelled">Cancelación</option>
          </select>
        </label>
        <label className="field">
          <span className="field-label-muted">Filtrar por empleado (ID)</span>
          <div className="input-with-icon" style={{ minWidth: 240 }}>
            <Icon name="search" size={18} />
            <input
              type="search"
              className="input"
              placeholder="ID de empleado, p. ej. emp-001"
              value={userId}
              onChange={(e) => onUserIdChange(e.target.value)}
              data-testid="audit-filter-user"
            />
          </div>
        </label>
      </div>

      {loading ? (
        <PageState variant="loading" title="Cargando auditoría…" testId="audit-loading" />
      ) : error ? (
        <ErrorAlert message={error} testId="audit-error" />
      ) : entries.length === 0 ? (
        <PageState
          variant="empty"
          icon="history"
          title="Sin registros de auditoría"
          text="No hay eventos de creación o cancelación para los filtros aplicados."
          testId="audit-empty"
        />
      ) : (
        <>
          <div className="table-wrap">
            <div className="table-scroll">
              <table className="data-table">
                <thead>
                  <tr>
                    <th scope="col">Fecha y hora del evento</th>
                    <th scope="col">Usuario</th>
                    <th scope="col">Acción</th>
                    <th scope="col">Sala y horario</th>
                    <th scope="col">Detalle / Motivo</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((entry) => (
                    <tr key={entry.auditId} data-testid={`audit-row-${entry.auditId}`}>
                      <td className="t-body-sm c-on-surface tabular">
                        {timeZone ? formatUtcDateTimeLabel(entry.timestamp, timeZone) : entry.timestamp.slice(0, 16).replace('T', ', ')}
                      </td>
                      <td className="t-label-md c-on-surface tabular">{entry.cancelledBy ?? entry.userId}</td>
                      <td>
                        {entry.action === 'BookingCreated' ? (
                          <Badge variant="success" icon="add_circle">
                            Creación
                          </Badge>
                        ) : (
                          <Badge variant="error" icon="cancel">
                            Cancelación
                          </Badge>
                        )}
                      </td>
                      <td className="t-body-sm c-on-surface tabular">
                        {nameFor(entry.roomId)} · {formatUtcDateLabel(entry.startTime, timeZone)}{' '}
                        {formatUtcTimeLabel(entry.startTime, timeZone)} – {formatUtcTimeLabel(entry.endTime, timeZone)}
                      </td>
                      <td className="t-body-sm cell-muted">
                        {entry.action === 'BookingCancelled'
                          ? entry.reason || 'Sin motivo registrado'
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Pagination
            page={data?.pagination.page ?? 1}
            pageSize={data?.pagination.pageSize ?? PAGE_SIZE}
            total={data?.pagination.total ?? 0}
            onPageChange={setPage}
            itemNoun="registros"
            numbered
            testId="audit-pagination"
          />
        </>
      )}
    </div>
  );
}
