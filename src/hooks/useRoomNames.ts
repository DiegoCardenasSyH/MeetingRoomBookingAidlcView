/*
 * useRoomNames — mapa roomId → sala para presentaciones (FR5, FR7, FR8).
 * La API expone las reservas/auditoría por roomId (UUID) y el catálogo solo
 * contiene salas activas: para salas desactivadas se muestra el roomId.
 * La caché (TTL 60 s) se invalida tras crear/editar/desactivar salas.
 */
import { useCallback, useEffect, useState } from 'react';
import type { Room } from '../types/api';
import { roomsApi } from '../api/rooms';

const CACHE_TTL_MS = 60_000;

let cache: { rooms: Room[]; at: number } | null = null;

function invalidate(): void {
  cache = null;
}

/** Invalida la caché tras una mutación de salas. */
export function invalidateRoomNames(): void {
  invalidate();
}

export interface UseRoomNamesResult {
  byId: Map<string, Room>;
  /** Nombre presentable de la sala: nombre si está activa; roomId si no. */
  nameFor: (roomId: string) => string;
  locationFor: (roomId: string) => string | null;
}

export function useRoomNames(): UseRoomNamesResult {
  const [rooms, setRooms] = useState<Room[]>(() => cache?.rooms ?? []);

  useEffect(() => {
    let cancelled = false;
    if (cache && Date.now() - cache.at < CACHE_TTL_MS) {
      setRooms(cache.rooms);
      return undefined;
    }
    roomsApi
      .list({ pageSize: 100 })
      .then((res) => {
        cache = { rooms: res.rooms, at: Date.now() };
        if (!cancelled) setRooms(res.rooms);
      })
      .catch(() => {
        // Sin nombres, las pantallas muestran el roomId (Q2: IDs, no nombres).
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const byId = new Map(rooms.map((room) => [room.roomId, room]));
  const nameFor = useCallback((roomId: string) => byId.get(roomId)?.name ?? roomId, [byId]);
  const locationFor = useCallback(
    (roomId: string) => byId.get(roomId)?.location ?? null,
    [byId],
  );

  return { byId, nameFor, locationFor };
}
