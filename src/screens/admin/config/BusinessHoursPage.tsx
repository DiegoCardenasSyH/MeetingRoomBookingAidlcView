/*
 * BusinessHoursPage — pantalla 9 "Horario laboral" (FR9.1).
 * Días habilitados, hora de apertura y cierre, zona horaria IANA.
 * Guarda con PUT /config/business-hours (admin) y muestra el toast del
 * diseño; valida apertura < cierre y zona horaria en el cliente y presenta
 * los errores de validación de la API (errors[]).
 */
import { useEffect, useState } from 'react';
import { isApiError } from '../../../api/errorTypes';
import type { BusinessHoursConfig, Weekday } from '../../../types/api';
import { configApi } from '../../../api/config';
import { useBusinessHours } from '../../../hooks/useBusinessHours';
import { ErrorAlert, PageState, Toast } from '../../../components/PageState';
import { Icon } from '../../../components/Icon';
import { timeZoneOptionLabel, weekdayLabel, WEEKDAY_ORDER, timeToMinutes } from '../../../lib/tz';

/** Zonas horarias IANA ofrecidas (las del diseño + UTC). */
const TIMEZONE_OPTIONS = ['America/Mexico_City', 'America/Bogota', 'Europe/Madrid', 'UTC'];

export function BusinessHoursPage() {
  const { config, loading, error, reload } = useBusinessHours();
  const [days, setDays] = useState<Set<Weekday>>(new Set());
  const [startTime, setStartTime] = useState('08:00');
  const [endTime, setEndTime] = useState('18:00');
  const [timezone, setTimezone] = useState('');
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (config && !loaded) {
      setDays(new Set(config.days));
      setStartTime(config.startTime);
      setEndTime(config.endTime);
      setTimezone(config.timezone);
      setLoaded(true);
    }
  }, [config, loaded]);
  const toggleDay = (day: Weekday) => {
    setDays((prev) => {
      const next = new Set(prev);
      if (next.has(day)) next.delete(day);
      else next.add(day);
      return next;
    });
  };

  const handleSave = async () => {
    setValidationError(null);
    setToast(null);
    if (days.size === 0) {
      setValidationError('Selecciona al menos un día de la semana habilitado.');
      return;
    }
    if (!timezone) {
      setValidationError('Selecciona una zona horaria IANA válida para guardar la configuración.');
      return;
    }
    if (timeToMinutes(endTime) <= timeToMinutes(startTime)) {
      setValidationError('La hora de cierre debe ser posterior a la hora de apertura.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        days: WEEKDAY_ORDER.filter((d) => days.has(d)),
        startTime,
        endTime,
        timezone,
      };
      await configApi.updateBusinessHours(payload);
      setToast('Cambios guardados. El nuevo horario laboral ya aplica a las búsquedas.');
    } catch (err) {
      if (isApiError(err)) {
        setValidationError(err.userMessage);
      } else {
        setValidationError('No se pudo guardar el horario laboral.');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <PageState variant="loading" title="Cargando horario laboral…" testId="bh-loading" />;
  }
  if (error) {
    return (
      <div className="page-container-narrow">
        <ErrorAlert message={error} testId="bh-error" />
        <button type="button" className="btn btn-outline" style={{ alignSelf: 'flex-start' }} onClick={reload} data-testid="bh-retry">
          Reintentar
        </button>
      </div>
    );
  }
  // El formulario se renderiza solo cuando la configuración ya hidrató los
  // controles (evita un frame con valores vacíos).
  if (!config || !loaded) return null;

  return (
    <div className="page-container-narrow">
      <header className="page-header">
        <div>
          <h1 className="t-headline-lg c-on-surface" style={{ margin: 0 }}>Horario laboral</h1>
          <p className="t-body-md c-muted" style={{ margin: '4px 0 0' }}>
            Define los días, horas habilitadas y zona horaria oficial para reservas.
          </p>
        </div>
      </header>

      {toast ? <Toast message={toast} testId="bh-toast" /> : null}
      {validationError ? <ErrorAlert message={validationError} testId="bh-validation" /> : null}

      <form
        noValidate
        className="section-card"
        onSubmit={(e) => {
          e.preventDefault();
          void handleSave();
        }}
      >
        <div>
          <span className="field-label" style={{ display: 'block', marginBottom: 8 }}>
            Días de la semana habilitados
          </span>
          <div className="grid cols-4">
            {WEEKDAY_ORDER.map((day) => (
              <label key={day} className={`checkbox-row${days.has(day) ? '' : ' unchecked'}`}>
                <input
                  type="checkbox"
                  checked={days.has(day)}
                  onChange={() => toggleDay(day)}
                  data-testid={`bh-day-${day}`}
                />
                <span>{weekdayLabel(day)}</span>
              </label>
            ))}
          </div>
        </div>

        <div className="grid cols-2">
          <label className="field">
            <span className="field-label">Hora de apertura</span>
            <input
              type="time"
              className="input input-tabular"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              data-testid="bh-open"
              required
            />
          </label>
          <label className="field">
            <span className="field-label">Hora de cierre</span>
            <input
              type="time"
              className="input input-tabular"
              value={endTime}
              onChange={(e) => setEndTime(e.target.value)}
              data-testid="bh-close"
              required
            />
          </label>
        </div>

        <label className="field">
          <span className="field-label">Zona horaria de la empresa</span>
          <select
            className="select"
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            data-testid="bh-tz"
          >
            {!TIMEZONE_OPTIONS.includes(timezone) && timezone ? (
              <option value={timezone}>{timeZoneOptionLabel(timezone)}</option>
            ) : null}
            {TIMEZONE_OPTIONS.map((tz) => (
              <option key={tz} value={tz}>
                {timeZoneOptionLabel(tz)}
              </option>
            ))}
          </select>
          <span className="field-error" style={{ visibility: timezone ? 'hidden' : 'visible' }}>
            <Icon name="error" size={15} />
            <span>Selecciona una zona horaria IANA válida para guardar la configuración.</span>
          </span>
        </label>

        <div className="divider-top" style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 'var(--sp-gutter-md)' }}>
          <button type="submit" className="btn btn-primary" disabled={saving} data-testid="bh-save">
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  );
}

export type { BusinessHoursConfig };
