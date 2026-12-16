/*
 * Modelo de presentación de conflictos de reserva (US4.5 / FR4.2).
 * Convierte un 409 problem+json (reserva en conflicto + hasta 3 sugerencias)
 * en el modelo que consume la pantalla de confirmación.
 */
import type { ApiError } from '../api/errorTypes';
import type { ConflictBookingRef, SlotSuggestion } from '../types/api';

export interface BookingConflictModel {
  /** Reserva que provoca el conflicto, si la API la envió. */
  conflicting: ConflictBookingRef | null;
  /** Huecos sugeridos por la API (máximo 3). */
  slots: SlotSuggestion[];
}

/**
 * Extrae el modelo de conflicto de un ApiError 409 (Booking Overlap).
 * Los campos provienen de las extensiones RFC 7807 del backend
 * (`conflictingBooking`, `suggestions`).
 */
export function modelBookingConflict(error: ApiError): BookingConflictModel {
  return {
    conflicting: error.extensions.conflictingBooking ?? null,
    slots: Array.isArray(error.extensions.suggestions)
      ? error.extensions.suggestions.slice(0, 3)
      : [],
  };
}

/** Bloqueos de desactivación de sala (409 con `blockingBookings`). */
export function modelBlockingBookings(error: ApiError) {
  return Array.isArray(error.extensions.blockingBookings) ? error.extensions.blockingBookings : [];
}
