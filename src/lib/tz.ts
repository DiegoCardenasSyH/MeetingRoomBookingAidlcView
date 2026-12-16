/*
 * Utilidades de zona horaria y formato.
 *
 * La API trabaja con timestamps UTC de precisión de minuto
 * (YYYY-MM-DDTHH:MM:00Z); la interfaz muestra horas de pared en la zona
 * horaria corporativa, que proviene de la configuración de horario laboral
 * (GET /config/business-hours). La conversión pared↔UTC se hace con
 * Intl.DateTimeFormat (sin dependencias externas).
 */

const MINUTE_MS = 60_000;

/** Zona segura para Intl: sin zona configurada se muestra en UTC. */
function safeZone(timeZone: string): string {
  return timeZone || 'UTC';
}

/** Offset (ms) de `timeZone` para el instante dado (UTC - pared = offset). */
export function timeZoneOffsetMs(date: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat('en-US', {
    timeZone: safeZone(timeZone),
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  const parts: Record<string, string> = {};
  for (const part of dtf.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = part.value;
  }
  const asUtc = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second),
  );
  const wallSeconds = Math.floor(date.getTime() / 1000) * 1000;
  return asUtc - wallSeconds;
}

/**
 * Convierte una fecha/hora de pared en la zona corporativa al instante UTC
 * en formato minuto exigido por la API ('YYYY-MM-DDTHH:MM:00Z').
 * `dateStr` = 'YYYY-MM-DD', `timeStr` = 'HH:MM'.
 */
export function wallToUtcIso(dateStr: string, timeStr: string, timeZone: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  let ts = Date.UTC(y, m - 1, d, hh, mm);
  // U = pared − offset (offset = pared − UTC).
  const offset = timeZoneOffsetMs(new Date(ts), timeZone);
  ts -= offset;
  // Refinamiento solo si el offset cambió al instante corregido (borde DST);
  // re-aplicar sin condición corrompería las horas normales.
  const offset2 = timeZoneOffsetMs(new Date(ts), timeZone);
  if (offset2 !== offset) {
    ts -= offset2;
  }
  return isoMinute(new Date(ts));
}

/** ISO UTC truncado a minuto: 'YYYY-MM-DDTHH:MM:00Z'. */
export function isoMinute(date: Date): string {
  return `${date.toISOString().slice(0, 19)}Z`;
}

/** Fecha ISO UTC → Date (tolerante a precisión de milisegundos). */
export function parseUtcIso(iso: string): Date {
  return new Date(iso);
}

/** Etiqueta de fecha en español: '14 dic 2026'. */
export function formatUtcDateLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('es', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: safeZone(timeZone),
  }).format(parseUtcIso(iso));
}

/** Etiqueta de hora: '10:00'. */
export function formatUtcTimeLabel(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat('es', {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    timeZone: safeZone(timeZone),
  }).format(parseUtcIso(iso));
}

/** Etiqueta de fecha y hora: '10 dic 2026, 09:42'. */
export function formatUtcDateTimeLabel(iso: string, timeZone: string): string {
  return `${formatUtcDateLabel(iso, timeZone)}, ${formatUtcTimeLabel(iso, timeZone)}`;
}

/** Etiqueta de fecha a partir de 'YYYY-MM-DD' (sin conversión de zona). */
export function formatWallDateLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  // Mediodía local evita el desfase del borde de día en zonas UTC-negativas.
  return new Intl.DateTimeFormat('es', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(y, m - 1, d, 12),
  );
}

/** Etiqueta de offset tipo 'GMT-6' para una zona horaria. */
export function gmtOffsetLabel(timeZone: string, at?: Date): string {
  // timeZoneOffsetMs = pared − UTC = el offset clásico de la zona
  // (p. ej. America/Mexico_City → -6h → 'GMT-6').
  const offsetMin = timeZoneOffsetMs(at ?? new Date(), timeZone) / MINUTE_MS;
  if (offsetMin === 0) return 'GMT';
  const sign = offsetMin > 0 ? '+' : '-';
  const abs = Math.abs(offsetMin);
  const hours = Math.floor(abs / 60);
  const minutes = abs % 60;
  return `GMT${sign}${hours}${minutes ? `:${String(minutes).padStart(2, '0')}` : ''}`;
}

/** Offset corto para selects: 'America/Mexico_City (GMT-6)'. */
export function timeZoneOptionLabel(timeZone: string, at?: Date): string {
  return `${timeZone} (${gmtOffsetLabel(timeZone, at)})`;
}

export const WEEKDAY_ORDER: WeekdayKey[] = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
];
type WeekdayKey = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

const WEEKDAY_LABELS: Record<WeekdayKey, string> = {
  monday: 'Lunes',
  tuesday: 'Martes',
  wednesday: 'Miércoles',
  thursday: 'Jueves',
  friday: 'Viernes',
  saturday: 'Sábado',
  sunday: 'Domingo',
};

export function weekdayLabel(day: WeekdayKey): string {
  return WEEKDAY_LABELS[day];
}

/** Lista de días habilitados como texto: 'Lun–Vie'. */
export function formatDaysShort(days: string[]): string {
  const enabled = WEEKDAY_ORDER.filter((d) => days.includes(d));
  if (enabled.length === 0) return '—';
  const labels = enabled.map((d) => WEEKDAY_LABELS[d].slice(0, 3));
  const contiguous = enabled.every((d, i) =>
    i === 0 ? true : WEEKDAY_ORDER.indexOf(d) === WEEKDAY_ORDER.indexOf(enabled[i - 1]) + 1,
  );
  if (contiguous && enabled.length > 1) {
    return `${labels[0]}–${labels[labels.length - 1]}`;
  }
  return labels.join(', ');
}

/** 'HH:MM' → minutos desde medianoche. */
export function timeToMinutes(time: string): number {
  const [hh, mm] = time.split(':').map(Number);
  return hh * 60 + mm;
}
