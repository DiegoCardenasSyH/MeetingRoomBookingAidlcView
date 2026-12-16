/*
 * Estados derivados de una reserva para la UI (FR5.1):
 * Confirmada (futura), En curso (hoy entre inicio y fin) y Cancelada.
 */
import type { Booking } from '../types/api';
import { Badge } from './Badge';

export interface BookingDisplayState {
  key: 'confirmed' | 'inprogress' | 'cancelled';
  label: 'Confirmada' | 'En curso' | 'Cancelada';
}

export function bookingDisplayState(booking: Booking, now: Date = new Date()): BookingDisplayState {
  if (booking.status === 'cancelled') {
    return { key: 'cancelled', label: 'Cancelada' };
  }
  const start = Date.parse(booking.startTime);
  const end = Date.parse(booking.endTime);
  if (now.getTime() >= start && now.getTime() < end) {
    return { key: 'inprogress', label: 'En curso' };
  }
  return { key: 'confirmed', label: 'Confirmada' };
}

export function isCancellable(booking: Booking, now: Date = new Date()): boolean {
  // El propietario puede cancelar antes del inicio (FR5.2); el admin siempre
  // puede (FR7.3) — esta función se usa en pantallas de empleado.
  return booking.status === 'confirmed' && now.getTime() < Date.parse(booking.startTime);
}

export function bookingStateBadge(state: BookingDisplayState, testId?: string) {
  const variant = state.key === 'confirmed' ? 'success' : state.key === 'inprogress' ? 'warning' : 'error';
  const icon = state.key === 'cancelled' ? 'cancel' : state.key === 'inprogress' ? 'schedule' : 'check_circle';
  return (
    <Badge variant={variant} icon={icon} testId={testId}>
      {state.label}
    </Badge>
  );
}
