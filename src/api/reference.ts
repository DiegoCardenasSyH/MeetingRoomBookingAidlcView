/**
 * Reference data loaders (FR3.2): the business-hours config and the holiday
 * calendar are read by several screens (E2/E3 grid, A6 form, A8 table). They
 * are cached for the session and invalidated when an admin writes them
 * (the backend invalidates its own 60 s cache on admin writes).
 */

import { getBusinessHours, listHolidays, listRooms } from './endpoints';
import type { BusinessHoursConfig, Holiday, Room } from '../domain/types';

let businessHoursCache: Promise<BusinessHoursConfig> | null = null;
let holidaysCache: Promise<Holiday[]> | null = null;
let roomCatalogCache: Promise<Map<string, Room>> | null = null;

/** Business-hours config, fetched once per session (retry on failure). */
export function loadBusinessHours(): Promise<BusinessHoursConfig> {
  businessHoursCache ??= getBusinessHours().catch((error: unknown) => {
    businessHoursCache = null;
    throw error;
  });
  return businessHoursCache;
}

/** Holiday list, fetched once per session (retry on failure). */
export function loadHolidays(): Promise<Holiday[]> {
  holidaysCache ??= listHolidays()
    .then((response) => response.holidays)
    .catch((error: unknown) => {
      holidaysCache = null;
      throw error;
    });
  return holidaysCache;
}

/**
 * Full active-room catalog keyed by roomId (pageSize 100 per call), used to
 * resolve booking.roomId into displayable room names without inventing an
 * endpoint. Pilot scale: a handful of rooms.
 */
export function loadRoomCatalog(): Promise<Map<string, Room>> {
  roomCatalogCache ??= (async () => {
    const map = new Map<string, Room>();
    const first = await listRooms(1, 100);
    for (const room of first.rooms) {
      map.set(room.roomId, room);
    }
    const pageCount = Math.ceil(first.total / 100);
    for (let page = 2; page <= pageCount; page++) {
      const next = await listRooms(page, 100);
      for (const room of next.rooms) {
        map.set(room.roomId, room);
      }
    }
    return map;
  })().catch((error: unknown) => {
    roomCatalogCache = null;
    throw error;
  });
  return roomCatalogCache;
}

/** Drops the caches after an admin write (routes 5-7, 14, 16-18). */
export function invalidateReferenceData(): void {
  businessHoursCache = null;
  holidaysCache = null;
  roomCatalogCache = null;
}
