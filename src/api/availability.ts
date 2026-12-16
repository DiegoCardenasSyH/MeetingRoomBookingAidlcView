/*
 * availabilityApi — GET /rooms/availability (FR3).
 * Consulta por rango UTC de precisión de minuto; devuelve una entrada por
 * sala activa con `alternatives` (≤3) cuando la sala no está disponible.
 */
import type { AvailabilityEntry } from '../types/api';
import { request } from './client';

export const availabilityApi = {
  query(params: { start: string; end: string }): Promise<AvailabilityEntry[]> {
    return request<AvailabilityEntry[]>('GET', '/rooms/availability', { query: params });
  },
};
