/*
 * AvailabilityPage — pantalla 2 "Buscar disponibilidad" (FR3).
 * Formulario fecha + franja (horas de pared en la zona corporativa), banner
 * de disponibilidad parcial (el rango cruza el cierre laboral), banner de
 * rango íntegramente no laborable (400 Outside Hours de la API, FR3.2),
 * estado sin disponibilidad y tabla de resultados con acciones de reserva.
 */
import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { isApiError } from '../../api/errorTypes';
import { availabilityApi } from '../../api/availability';
import type { AvailabilityEntry, Weekday } from '../../types/api';
import { useBusinessHours } from '../../hooks/useBusinessHours';
import { ErrorAlert, PageState } from '../../components/PageState';
import { Badge } from '../../components/Badge';
import { Icon } from '../../components/Icon';
import {
  formatWallDateLabel,
  timeToMinutes,
  wallToUtcIso,
  gmtOffsetLabel,
} from '../../lib/tz';

type SearchStatus = 'idle' | 'loading' | 'results' | 'outside' | 'empty' | 'error';

export function AvailabilityPage() {
  const navigate = useNavigate();
  const { config, loading: configLoading, error: configError, reload } = useBusinessHours();

  const todayIso = new Date().toISOString().slice(0, 10);
  const [date, setDate] = useState(todayIso);
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:30');
  const [status, setStatus] = useState<SearchStatus>('idle');
  const [entries, setEntries] = useState<AvailabilityEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [searchedRange, setSearchedRange] = useState<{ start: string; end: string } | null>(null);
  const [partialRange, setPartialRange] = useState<{ start: string; end: string } | null>(null);

  const tzLabel = config ? `${config.timezone} (${gmtOffsetLabel(config.timezone)})` : '';

  /** ¿El rango solicitado cruza el cierre laboral de un día hábil? */
  const partial: { start: string; end: string } | null = useMemo(() => {
    if (!config) return null;
    const dayKey = weekdayKeyOf(date, config.timezone);
    if (!config.days.includes(dayKey)) return null;
    const startMin = timeToMinutes(startTime);
    const endMin = timeToMinutes(endTime);
    const closeMin = timeToMinutes(config.endTime);
    if (endMin > closeMin && startMin < closeMin) {
      return { start: startTime, end: config.endTime };
    }
    return null;
  }, [config, date, startTime, endTime]);

  const handleSearch = async (event?: FormEvent, override?: { start: string; end: string }) => {
    event?.preventDefault();
    if (!config) return;
    const start = override?.start ?? startTime;
    const end = override?.end ?? endTime;
    setStatus('loading');
    setError(null);
    setPartialRange(partial);
    try {
      const startIso = wallToUtcIso(date, start, config.timezone);
      const endIso = wallToUtcIso(date, end, config.timezone);
      const result = await availabilityApi.query({ start: startIso, end: endIso });
      setSearchedRange({ start, end });
      setEntries(result);
      setStatus(result.every((e) => !e.available) ? 'empty' : 'results');
    } catch (err) {
      if (isApiError(err) && err.status === 400 && err.title === 'Outside Hours') {
        // Rango íntegramente no laborable o festivo (FR3.2).
        setStatus('outside');
        setSearchedRange(null);
      } else {
        setError(isApiError(err) ? err.userMessage : 'No se pudo consultar la disponibilidad.');
        setStatus('error');
      }
    }
  };

  const adjustPartial = () => {
    if (!partialRange || !config) return;
    setEndTime(partialRange.end);
    void handleSearch(undefined, { start: partialRange.start, end: partialRange.end });
  };

  const outsideHours = config
    ? `Las reservas solo están permitidas ${daysText(config.days)} entre las ${config.startTime} y las ${config.endTime} (${config.timezone}).`
    : '';

  const availableCount = entries.filter((e) => e.available).length;

  return (
    <div className="page-container">
      <header className="page-header">
        <div>
          <h1 className="t-headline-lg c-on-surface" style={{ margin: 0 }}>Buscar disponibilidad</h1>
          <p className="t-body-md c-muted" style={{ margin: '4px 0 0', display: 'flex', alignItems: 'center', gap: 6 }}>
            <Icon name="public" size={16} />
            <span>
              Zona horaria de la empresa: <strong className="t-label-md c-on-surface">{tzLabel || '…'}</strong>
            </span>
          </p>
        </div>
      </header>

      {configError ? (
        <ErrorAlert message={configError} testId="config-error" />
      ) : null}

      {configError ? (
        <button type="button" className="btn btn-outline" style={{ alignSelf: 'flex-start' }} onClick={reload} data-testid="config-retry">
          Reintentar
        </button>
      ) : null}

      {configLoading ? (
        <PageState variant="loading" title="Cargando configuración…" testId="config-loading" />
      ) : config ? (
        <>
          <section className="panel">
            <form className="grid cols-4" style={{ alignItems: 'end' }} onSubmit={handleSearch}>
              <label className="field">
                <span className="field-label">Fecha</span>
                <input
                  type="date"
                  className="input input-tabular"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  data-testid="availability-date"
                  required
                />
              </label>
              <label className="field">
                <span className="field-label">Hora de inicio</span>
                <input
                  type="time"
                  className="input input-tabular"
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  data-testid="availability-start"
                  required
                />
              </label>
              <label className="field">
                <span className="field-label">Hora de fin</span>
                <input
                  type="time"
                  className="input input-tabular"
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  data-testid="availability-end"
                  required
                />
              </label>
              <button
                type="submit"
                className="btn btn-primary"
                style={{ minHeight: 42 }}
                disabled={status === 'loading'}
                data-testid="availability-search"
              >
                {status === 'loading' ? (
                  <>
                    <Icon name="progress_activity" size={18} className="spinner" />
                    <span>Buscando…</span>
                  </>
                ) : (
                  <>
                    <Icon name="search" size={18} />
                    <span>Buscar salas</span>
                  </>
                )}
              </button>
            </form>
          </section>

          {partialRange && partial ? (
            <div className="alert alert-warning" data-testid="partial-banner" style={{ justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                <Icon name="schedule" size={20} className="c-warning" />
                <div className="t-body-md c-on-warning-container">
                  <p className="t-label-lg c-on-warning-container" style={{ margin: 0 }}>
                    Disponibilidad parcial: el rango cruza el cierre laboral ({config.endTime})
                  </p>
                  <p className="t-body-sm" style={{ margin: '2px 0 0' }}>
                    El tramo consultable dentro del horario laboral es{' '}
                    <strong className="tabular">
                      {partial.start} – {partial.end}
                    </strong>
                    . Ajusta la hora de fin a las {partial.end} o antes para poder reservar.
                  </p>
                </div>
              </div>
              <button type="button" className="btn btn-outline btn-sm" onClick={adjustPartial} data-testid="partial-adjust">
                Ajustar a {partialRange.start} – {partialRange.end}
              </button>
            </div>
          ) : null}

          {status === 'outside' ? (
            <div className="alert alert-neutral alert-center" data-testid="outside-banner">
              <Icon name="event_busy" size={28} className="c-muted" />
              <h2 className="t-title-md c-on-surface" style={{ margin: 0 }}>
                Consulta fuera del horario laboral
              </h2>
              <p className="t-body-md c-muted" style={{ margin: 0 }}>{outsideHours}</p>
            </div>
          ) : null}

          {status === 'empty' ? (
            <div className="alert alert-neutral alert-center" data-testid="empty-banner">
              <Icon name="meeting_room" size={28} className="c-muted" />
              <h2 className="t-title-md c-on-surface" style={{ margin: 0 }}>
                Sin disponibilidad en este horario
              </h2>
              <p className="t-body-md c-muted" style={{ margin: 0 }}>
                Todas las salas activas están ocupadas el {formatWallDateLabel(date)}
                {searchedRange
                  ? ` de ${searchedRange.start} a ${searchedRange.end}`
                  : ''}
                . Prueba con otro horario o fecha.
              </p>
            </div>
          ) : null}

          {status === 'error' && error ? <ErrorAlert message={error} testId="availability-error" /> : null}

          {status === 'results' ? (
            <section className="stack-sm" data-testid="results-section">
              <div className="row-between">
                <h2 className="t-title-md c-on-surface" style={{ margin: 0 }}>
                  Resultados para el {formatWallDateLabel(date)} ·{' '}
                  <span className="tabular">
                    {searchedRange ? `${searchedRange.start} – ${searchedRange.end}` : ''}
                  </span>
                </h2>
                <span className="t-body-sm c-muted tabular">
                  {entries.length} salas activas ({availableCount} disponibles)
                </span>
              </div>

              <div className="table-wrap">
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th scope="col">Sala</th>
                        <th scope="col">Capacidad</th>
                        <th scope="col">Ubicación</th>
                        <th scope="col">Estado</th>
                        <th scope="col" className="cell-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody>
                      {entries.map((entry) => (
                        <tr key={entry.roomId} data-testid={`availability-row-${entry.roomId}`}>
                          <td className="t-label-lg c-on-surface">{entry.room.name}</td>
                          <td className="t-body-md c-on-surface tabular">{entry.room.capacity} personas</td>
                          <td className="t-body-md cell-muted">{entry.room.location}</td>
                          <td>
                            {entry.available ? (
                              <Badge variant="success" icon="check_circle" testId={`badge-available-${entry.roomId}`}>
                                Disponible
                              </Badge>
                            ) : (
                              <Badge variant="error" icon="block" testId={`badge-occupied-${entry.roomId}`}>
                                Ocupada
                              </Badge>
                            )}
                          </td>
                          <td className="cell-right">
                            {entry.available ? (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() =>
                                  navigate(
                                    `/book/new?roomId=${encodeURIComponent(entry.roomId)}&start=${encodeURIComponent(
                                      wallToUtcIso(date, searchedRange?.start ?? startTime, config.timezone),
                                    )}&end=${encodeURIComponent(wallToUtcIso(date, searchedRange?.end ?? endTime, config.timezone))}`,
                                  )
                                }
                                data-testid={`room-reserve-${entry.roomId}`}
                              >
                                Reservar
                              </button>
                            ) : (
                              <span className="t-body-sm cell-muted">—</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/** Clave de día ('monday'…) de una fecha YYYY-MM-DD en la zona dada. */
function weekdayKeyOf(dateStr: string, timeZone: string): Weekday {
  const [y, m, d] = dateStr.split('-').map(Number);
  // Mediodía UTC evita el desfase del borde de día al proyectar a la zona.
  const dtf = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short' });
  const short = dtf.format(new Date(Date.UTC(y, m - 1, d, 12)));
  const map: Record<string, Weekday> = {
    Mon: 'monday',
    Tue: 'tuesday',
    Wed: 'wednesday',
    Thu: 'thursday',
    Fri: 'friday',
    Sat: 'saturday',
    Sun: 'sunday',
  };
  return map[short] ?? 'monday';
}

function daysText(days: string[]): string {
  const labels: Record<string, string> = {
    monday: 'lunes',
    tuesday: 'martes',
    wednesday: 'miércoles',
    thursday: 'jueves',
    friday: 'viernes',
    saturday: 'sábado',
    sunday: 'domingo',
  };
  const names = days.map((d) => labels[d] ?? d);
  if (names.length === 0) return 'en ningún día';
  if (names.length === 1) return `el ${names[0]}`;
  return `de ${names.slice(0, -1).join(', ')} a ${names[names.length - 1]}`;
}
