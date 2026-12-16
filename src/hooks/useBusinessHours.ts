/*
 * useBusinessHours — horario laboral corporativo con caché (FR3, FR9.1).
 * Las pantallas lo usan para la zona horaria del encabezado, la conversión
 * pared↔UTC y los umbrales de horario laboral. `reload` invalida la caché.
 */
import { useCallback, useEffect, useState } from 'react';
import type { BusinessHoursConfig } from '../types/api';
import { getBusinessHoursCached, invalidateBusinessHoursCache } from '../api/config';
import { isApiError } from '../api/errorTypes';

export interface UseBusinessHoursResult {
  config: BusinessHoursConfig | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useBusinessHours(): UseBusinessHoursResult {
  const [config, setConfig] = useState<BusinessHoursConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    getBusinessHoursCached()
      .then((value) => {
        if (!cancelled) setConfig(value);
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(isApiError(err) ? err.userMessage : 'No se pudo cargar la configuración.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const reload = useCallback(() => {
    invalidateBusinessHoursCache();
    setAttempt((n) => n + 1);
  }, []);

  return { config, loading, error, reload };
}
