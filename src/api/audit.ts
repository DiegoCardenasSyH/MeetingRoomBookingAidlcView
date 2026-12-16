/*
 * auditApi — pista de auditoría de reservas, solo admin (FR8).
 * Filtros: action (BookingCreated|BookingCancelled), userId, roomId,
 * startDate/endDate (YYYY-MM-DD, inclusive) y paginación (page, pageSize).
 */
import type { AuditAction, AuditListResponse, AuditQuery } from '../types/api';
import { request } from './client';

export const auditApi = {
  list(query: AuditQuery = {}): Promise<AuditListResponse> {
    return request<AuditListResponse>('GET', '/audit', {
      query: query as Record<string, string | number | undefined>,
    });
  },
};

export type { AuditAction };
