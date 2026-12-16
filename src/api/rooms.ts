/*
 * roomsApi — catálogo y administración de salas (FR2, FR6).
 * GET /rooms solo devuelve salas activas, ordenadas por nombre.
 */
import type {
  Room,
  RoomDeactivationResponse,
  RoomInput,
  RoomListResponse,
  RoomUpdateInput,
} from '../types/api';
import { request } from './client';

export const roomsApi = {
  list(params: { page?: number; pageSize?: number } = {}): Promise<RoomListResponse> {
    return request<RoomListResponse>('GET', '/rooms', { query: params });
  },

  get(roomId: string): Promise<Room> {
    return request<Room>('GET', `/rooms/${encodeURIComponent(roomId)}`);
  },

  create(input: RoomInput): Promise<Room> {
    return request<Room>('POST', '/rooms', { body: input });
  },

  update(roomId: string, input: RoomUpdateInput): Promise<Room> {
    return request<Room>('PUT', `/rooms/${encodeURIComponent(roomId)}`, { body: input });
  },

  /** Desactivación lógica (soft delete); 409 con blockingBookings si hay reservas. */
  deactivate(roomId: string): Promise<RoomDeactivationResponse> {
    return request<RoomDeactivationResponse>('DELETE', `/rooms/${encodeURIComponent(roomId)}`);
  },
};
