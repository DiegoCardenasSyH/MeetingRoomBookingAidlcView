/*
 * Error tipado de la API (FR10.2): mapea los problemas RFC 7807 del backend
 * sin exponer detalles internos. Las extensiones del contrato
 * (errors[], conflictingBooking, suggestions[], blockingBookings[]) quedan
 * disponibles para las pantallas que las presentan.
 */
import type {
  BlockingBooking,
  ConflictBookingRef,
  SlotSuggestion,
} from '../types/api';

export interface ApiErrorExtensions {
  errors?: string[];
  conflictingBooking?: ConflictBookingRef;
  suggestions?: SlotSuggestion[];
  blockingBookings?: BlockingBooking[];
}

export class ApiError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail?: string;
  readonly extensions: ApiErrorExtensions;

  constructor(status: number, title: string, detail?: string, extensions: ApiErrorExtensions = {}) {
    super(detail ? `${title}: ${detail}` : title);
    this.name = 'ApiError';
    this.status = status;
    this.title = title;
    this.detail = detail;
    this.extensions = extensions;
  }

  /** Mensaje presentable para la UI (sin detalles internos, FR10.2). */
  get userMessage(): string {
    // Fallo de conexión: mensaje de red construido localmente.
    if (this.status === 0) return this.detail ?? this.title;
    // Errores del servidor: detalle genérico sin contenido técnico interno.
    if (this.status >= 500) {
      return 'El servicio no está disponible en este momento. Inténtalo de nuevo en unos minutos.';
    }
    if (this.extensions.errors && this.extensions.errors.length > 0) {
      return this.extensions.errors.join(' · ');
    }
    return this.detail ?? this.title;
  }
}

/** Guard de tipo para manejar errores del cliente API. */
export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
