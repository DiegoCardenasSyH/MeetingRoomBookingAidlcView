/*
 * configApi — horario laboral, festivos y límite de tasa (FR9).
 * Lecturas para cualquier usuario autenticado; escrituras solo admin.
 * Incluye una caché en memoria del horario laboral (TTL 60 s) usada por las
 * pantallas que muestran la zona horaria corporativa; las escrituras la
 * invalidan (el backend también invalida su caché de configuración).
 */
import type {
  BusinessHoursConfig,
  BusinessHoursInput,
  Holiday,
  HolidayInput,
  HolidayListResponse,
  RateLimitConfig,
  RateLimitInput,
} from '../types/api';
import { request } from './client';

const CACHE_TTL_MS = 60_000;

let cachedBusinessHours: { value: BusinessHoursConfig; at: number } | null = null;

function invalidateBusinessHoursCache(): void {
  cachedBusinessHours = null;
}

export const configApi = {
  getBusinessHours(): Promise<BusinessHoursConfig> {
    return request<BusinessHoursConfig>('GET', '/config/business-hours');
  },

  updateBusinessHours(input: BusinessHoursInput): Promise<BusinessHoursConfig> {
    invalidateBusinessHoursCache();
    return request<BusinessHoursConfig>('PUT', '/config/business-hours', { body: input });
  },

  listHolidays(): Promise<HolidayListResponse> {
    return request<HolidayListResponse>('GET', '/config/business-hours/holidays');
  },

  /** Alta por fecha (upsert); la fecha existente se actualiza → 201. */
  upsertHoliday(input: HolidayInput): Promise<Holiday> {
    return request<Holiday>('POST', '/config/business-hours/holidays', { body: input });
  },

  /** Renombrar festivo por fecha; fecha desconocida → 404. */
  renameHoliday(date: string, name: string): Promise<Holiday> {
    return request<Holiday>('PUT', '/config/business-hours/holidays', {
      body: { name },
      query: { date },
    });
  },

  /** Eliminar festivo por fecha → 204. */
  deleteHoliday(date: string): Promise<void> {
    return request<void>('DELETE', '/config/business-hours/holidays', { query: { date } });
  },

  getRateLimit(): Promise<RateLimitConfig> {
    return request<RateLimitConfig>('GET', '/config/rate-limit');
  },

  updateRateLimit(input: RateLimitInput): Promise<RateLimitConfig> {
    return request<RateLimitConfig>('PUT', '/config/rate-limit', { body: input });
  },
};

/**
 * Horario laboral con caché en memoria para el encabezado y la conversión
 * de zona horaria de las pantallas de empleado.
 */
export async function getBusinessHoursCached(): Promise<BusinessHoursConfig> {
  if (cachedBusinessHours && Date.now() - cachedBusinessHours.at < CACHE_TTL_MS) {
    return cachedBusinessHours.value;
  }
  const value = await configApi.getBusinessHours();
  cachedBusinessHours = { value, at: Date.now() };
  return value;
}

export { invalidateBusinessHoursCache };
