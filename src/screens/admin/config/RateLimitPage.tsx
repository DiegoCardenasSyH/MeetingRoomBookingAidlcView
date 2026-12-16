/*
 * RateLimitPage — pantalla 11 "Límite de tasa" (FR9.3, nueva — decisión Q1).
 * Configuración del límite de tasa por usuario (PUT /config/rate-limit),
 * siguiendo el design system de ./uiux/. Muestra la configuración vigente,
 * valida mínimos (≥1) en el cliente y presenta los errores de la API.
 */
import { useCallback, useEffect, useState } from 'react';
import { isApiError } from '../../../api/errorTypes';
import { configApi } from '../../../api/config';
import { ErrorAlert, PageState, Toast } from '../../../components/PageState';
import { Icon } from '../../../components/Icon';

type LoadStatus = 'loading' | 'ready' | 'error';

export function RateLimitPage() {
  const [requestsPerMinute, setRequestsPerMinute] = useState('');
  const [windowSeconds, setWindowSeconds] = useState('');
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    setError(null);
    try {
      const value = await configApi.getRateLimit();
      setRequestsPerMinute(String(value.requestsPerMinute));
      setWindowSeconds(String(value.windowSeconds));
      setStatus('ready');
    } catch (err) {
      setError(isApiError(err) ? err.userMessage : 'No se pudo cargar la configuración.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleSave = async () => {
    setValidationError(null);
    setToast(null);
    const rpm = Number(requestsPerMinute);
    const window = Number(windowSeconds);
    if (!Number.isInteger(rpm) || rpm < 1) {
      setValidationError('Las peticiones permitidas deben ser un número entero mayor o igual a 1.');
      return;
    }
    if (!Number.isInteger(window) || window < 1) {
      setValidationError('La duración de la ventana debe ser un número entero mayor o igual a 1.');
      return;
    }
    setSaving(true);
    try {
      await configApi.updateRateLimit({ requestsPerMinute: rpm, windowSeconds: window });
      setToast('Límite de tasa actualizado. Se aplica de inmediato.');
    } catch (err) {
      if (isApiError(err)) {
        setValidationError(err.userMessage);
      } else {
        setValidationError('No se pudo guardar el límite de tasa.');
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page-container-narrow">
      <header className="page-header">
        <div>
          <h1 className="t-headline-lg c-on-surface" style={{ margin: 0 }}>Límite de tasa</h1>
          <p className="t-body-md c-muted" style={{ margin: '4px 0 0' }}>
            Configuración del límite de solicitudes por usuario para reservas y configuración.
          </p>
        </div>
      </header>

      {toast ? <Toast message={toast} testId="rl-toast" /> : null}
      {validationError ? <ErrorAlert message={validationError} testId="rl-validation" /> : null}
      {status === 'error' && error ? <ErrorAlert message={error} testId="rl-error" /> : null}
      {status === 'error' ? (
        <button type="button" className="btn btn-outline" style={{ alignSelf: 'flex-start' }} onClick={() => void load()} data-testid="rl-retry">
          Reintentar
        </button>
      ) : null}

      {status === 'loading' ? (
        <PageState variant="loading" title="Cargando configuración…" testId="rl-loading" />
      ) : status === 'ready' ? (
        <form
          noValidate
          className="section-card"
          onSubmit={(e) => {
            e.preventDefault();
            void handleSave();
          }}
        >
          <div className="alert alert-neutral" style={{ padding: 12 }}>
            <Icon name="info" size={18} className="c-muted" />
            <span className="t-body-sm c-muted">
              Cada usuario dispone de un límite independiente. Los cambios se aplican de inmediato
              a los endpoints de reservas y configuración.
            </span>
          </div>

          <div className="grid cols-2">
            <label className="field">
              <span className="field-label">Peticiones permitidas *</span>
              <input
                type="number"
                min={1}
                className="input input-tabular"
                value={requestsPerMinute}
                onChange={(e) => setRequestsPerMinute(e.target.value)}
                data-testid="rl-requests"
                required
              />
            </label>
            <label className="field">
              <span className="field-label">Duración de la ventana (segundos) *</span>
              <input
                type="number"
                min={1}
                className="input input-tabular"
                value={windowSeconds}
                onChange={(e) => setWindowSeconds(e.target.value)}
                data-testid="rl-window"
                required
              />
            </label>
          </div>

          <div className="divider-top" style={{ display: 'flex', justifyContent: 'flex-end', paddingTop: 'var(--sp-gutter-md)' }}>
            <button type="submit" className="btn btn-primary" disabled={saving} data-testid="rl-save">
              {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      ) : null}
    </div>
  );
}
