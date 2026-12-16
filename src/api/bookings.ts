/*
 * bookingsApi — creación idempotente, listado, detalle y cancelación (FR4, FR5, FR7).
 * POST /bookings exige la cabecera Idempotency-Key: la genera el cliente
 * (uuid por intento) salvo que el llamador aporte una explícita.
 */
import type {
  Booking,
  BookingListResponse,
  CreateBookingInput,
} from '../types/api';
import { request } from './client';

export const bookingsApi = {
  create(input: CreateBookingInput): Promise<Booking> {
    // 201 = creada / 200 = replay con la misma Idempotency-Key.
    return request<Booking>('POST', '/bookings', { body: input });
  },

  list(
    params: { userId?: string; page?: number; pageSize?: number } = {},
  ): Promise<BookingListResponse> {
    return request<BookingListResponse>('GET', '/bookings', { query: params });
  },

  get(bookingId: string): Promise<Booking> {
    return request<Booking>('GET', `/bookings/${encodeURIComponent(bookingId)}`);
  },

  /** Cancelación idempotente: repetida responde 200 sin error (FR5.2). */
  cancel(bookingId: string, reason?: string): Promise<Booking> {
    return request<Booking>('DELETE', `/bookings/${encodeURIComponent(bookingId)}`, {
      body: reason ? { reason } : undefined,
    });
  },
};
