/*
 * mock-api.mjs — servidor de contrato para la VALIDACIÓN VISUAL (Step 10).
 *
 * NO forma parte de la aplicación: es un arnés de capturas que replica el
 * contrato HTTP documentado en
 * aidlc/spaces/default/codekb/meeting-room-booking-app/api-documentation.md
 * (mismas rutas, payloads, problem+json y códigos de estado) con datos en
 * memoria, para poder capturar las pantallas con datos realistas cuando la
 * API real no está en marcha (Docker detenido en esta sesión). La
 * integración contra la API real se valida en la etapa Build and Test.
 *
 * Puerto: 3000 (el proxy de dev/preview apunta ahí).
 * Contraseña del arnés: 'demo' (solo mock; no son credenciales reales).
 * Usuarios coherentes con el seed: admin-001/admin@demo.local (admin),
 * emp-001/empleado@demo.local (employee).
 */
import http from 'node:http';

const PORT = 3000;

// ---------- Estado en memoria ----------
const rooms = [
  { roomId: '11111111-1111-4111-8111-111111111111', name: 'Sala Roble', capacity: 8, location: 'Piso 3 · Ala Norte', status: 'active' },
  { roomId: '22222222-2222-4222-8222-222222222222', name: 'Sala Cedro', capacity: 12, location: 'Piso 3 · Ala Sur', status: 'active' },
  { roomId: '33333333-3333-4333-8333-333333333333', name: 'Sala Pino', capacity: 4, location: 'Piso 2 · Ala Este', status: 'active' },
  { roomId: '44444444-4444-4444-8444-444444444444', name: 'Sala Álamo', capacity: 16, location: 'Piso 4 · Dirección', status: 'active' },
  { roomId: '55555555-5555-4555-8555-555555555555', name: 'Sala Nogal', capacity: 6, location: 'Piso 2 · Ala Oeste', status: 'active' },
];

const users = {
  'admin-001': { employeeId: 'admin-001', email: 'admin@demo.local', displayName: 'Admin Demo', role: 'admin', password: 'demo' },
  'emp-001': { employeeId: 'emp-001', email: 'empleado@demo.local', displayName: 'Empleado Demo', role: 'employee', password: 'demo' },
};

let bookingSeq = 0;
const bookings = [
  {
    bookingId: 'b-future-emp1', roomId: rooms[0].roomId, userId: 'emp-001',
    startTime: '2026-12-16T16:00:00Z', endTime: '2026-12-16T17:30:00Z',
    status: 'confirmed', idempotencyKey: 'seed-1', cancellationReason: null, createdAt: '2026-12-10T09:42:00Z',
  },
  {
    bookingId: 'b-inprogress-emp1', roomId: rooms[2].roomId, userId: 'emp-001',
    startTime: '2026-12-15T14:00:00Z', endTime: '2026-12-15T16:30:00Z',
    status: 'confirmed', idempotencyKey: 'seed-2', cancellationReason: null, createdAt: '2026-12-08T16:15:00Z',
  },
  {
    bookingId: 'b-cancelled-emp1', roomId: rooms[1].roomId, userId: 'emp-001',
    startTime: '2026-12-04T21:00:00Z', endTime: '2026-12-04T22:00:00Z',
    status: 'cancelled', idempotencyKey: 'seed-3', cancellationReason: 'Ya no necesito la sala', createdAt: '2026-12-01T11:05:00Z',
  },
  {
    bookingId: 'b-other-1', roomId: rooms[3].roomId, userId: 'emp-1089',
    startTime: '2026-12-16T15:00:00Z', endTime: '2026-12-16T17:00:00Z',
    status: 'confirmed', idempotencyKey: 'seed-4', cancellationReason: null, createdAt: '2026-12-09T10:00:00Z',
  },
  // Franja 10:00–11:30 corporativa de HOY (16:00–17:30Z) ocupada en las 5 salas:
  // la búsqueda por defecto del arnés muestra el estado "Sin disponibilidad".
  {
    bookingId: 'b-occupied-roble', roomId: rooms[0].roomId, userId: 'emp-1089',
    startTime: '2026-12-15T16:00:00Z', endTime: '2026-12-15T17:30:00Z',
    status: 'confirmed', idempotencyKey: 'seed-5', cancellationReason: null, createdAt: '2026-12-14T08:00:00Z',
  },
  {
    bookingId: 'b-occupied-cedro', roomId: rooms[1].roomId, userId: 'emp-1089',
    startTime: '2026-12-15T16:00:00Z', endTime: '2026-12-15T17:30:00Z',
    status: 'confirmed', idempotencyKey: 'seed-6', cancellationReason: null, createdAt: '2026-12-14T08:05:00Z',
  },
  {
    bookingId: 'b-occupied-pino', roomId: rooms[2].roomId, userId: 'emp-1089',
    startTime: '2026-12-15T16:00:00Z', endTime: '2026-12-15T17:30:00Z',
    status: 'confirmed', idempotencyKey: 'seed-7', cancellationReason: null, createdAt: '2026-12-14T08:10:00Z',
  },
  {
    bookingId: 'b-occupied-alamo', roomId: rooms[3].roomId, userId: 'emp-1089',
    startTime: '2026-12-15T16:00:00Z', endTime: '2026-12-15T17:30:00Z',
    status: 'confirmed', idempotencyKey: 'seed-8', cancellationReason: null, createdAt: '2026-12-14T08:15:00Z',
  },
  {
    bookingId: 'b-occupied-nogal', roomId: rooms[4].roomId, userId: 'emp-1089',
    startTime: '2026-12-15T16:00:00Z', endTime: '2026-12-15T17:30:00Z',
    status: 'confirmed', idempotencyKey: 'seed-9', cancellationReason: null, createdAt: '2026-12-14T08:20:00Z',
  },
];

const auditLog = [
  {
    auditId: 'a-1', userId: 'emp-001', action: 'BookingCreated', roomId: rooms[0].roomId,
    startTime: bookings[0].startTime, endTime: bookings[0].endTime, timestamp: bookings[0].createdAt, idempotencyKey: 'seed-1',
  },
  {
    auditId: 'a-2', userId: 'emp-001', action: 'BookingCancelled', roomId: rooms[1].roomId,
    startTime: bookings[2].startTime, endTime: bookings[2].endTime, timestamp: '2026-12-03T14:20:00Z',
    cancelledBy: 'emp-001', reason: 'Ya no necesito la sala',
  },
  {
    auditId: 'a-3', userId: 'emp-1089', action: 'BookingCreated', roomId: rooms[3].roomId,
    startTime: bookings[3].startTime, endTime: bookings[3].endTime, timestamp: bookings[3].createdAt, idempotencyKey: 'seed-4',
  },
];

let businessHours = { days: ['monday', 'tuesday', 'wednesday', 'thursday', 'friday'], startTime: '08:00', endTime: '18:00', timezone: 'America/Mexico_City' };
const holidays = [{ date: '2026-12-25', name: 'Navidad' }];
let rateLimit = { requestsPerMinute: 10, windowSeconds: 60 };

// Registro de refresh tokens (rotación); clave → userId.
const refreshTokens = new Map();
let accessSeq = 0;

// ---------- Utilidades de contrato ----------
function b64url(obj) {
  return Buffer.from(JSON.stringify(obj)).toString('base64url');
}

function makeTokens(user) {
  const exp = Math.floor(Date.now() / 1000) + 15 * 60;
  const accessToken = `${b64url({ alg: 'HS256', typ: 'JWT' })}.${b64url({ sub: user.employeeId, role: user.role, exp })}.${accessSeq++}-mock`;
  const refreshToken = `rt-${user.employeeId}-${accessSeq++}-${Date.now()}`;
  refreshTokens.set(refreshToken, user.employeeId);
  return { accessToken, refreshToken, user: { employeeId: user.employeeId, displayName: user.displayName, role: user.role } };
}

function problem(status, title, detail, extra = {}) {
  return {
    status,
    type: `https://meeting-room-booking.example.com/errors/${title.toLowerCase().replace(/\s+/g, '-')}`,
    title,
    ...(detail ? { detail } : {}),
    instance: '/api',
    ...extra,
  };
}

function send(res, status, body, contentType = 'application/json') {
  const payload = body === undefined ? '' : JSON.stringify(body);
  res.writeHead(status, { 'Content-Type': contentType, 'Content-Length': Buffer.byteLength(payload) });
  res.end(payload);
}

function sendProblem(res, problemBody) {
  send(res, problemBody.status, problemBody, 'application/problem+json');
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (chunk) => (data += chunk));
    req.on('end', () => {
      if (!data) return resolve({});
      try {
        resolve(JSON.parse(data));
      } catch {
        resolve(null);
      }
    });
  });
}

function authenticate(req) {
  const header = req.headers.authorization ?? '';
  const match = /^Bearer (.+)$/.exec(header);
  if (!match) return null;
  try {
    const [, payload] = match[1].split('.');
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (!claims.exp || claims.exp * 1000 < Date.now()) return null;
    const user = users[claims.sub];
    return user ? { userId: user.employeeId, role: user.role } : null;
  } catch {
    return null;
  }
}

function overlaps(aStart, aEnd, bStart, bEnd) {
  return aStart < bEnd && bStart < aEnd;
}

/** ¿El rango [start,end) está íntegramente fuera de horario/festivo? */
function rangeFullyOutside(startIso, endIso) {
  const start = new Date(startIso);
  const end = new Date(endIso);
  // Recorre por horas dentro del rango; si alguna hora cae en horario
  // laboral (día hábil, hora en [open, close), no festivo) no es íntegro.
  const dayNames = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
  const cursor = new Date(start);
  while (cursor < end) {
    const dayKey = dayNames[cursor.getUTCDay()];
    // Aproximación del arnés: evalúa el día en la zona corporativa vía el
    // desplazamiento fijo del compose local (Mexico_City, UTC-6 en diciembre).
    const wallHour = (cursor.getUTCHours() + 24 - 6) % 24;
    const open = Number(businessHours.startTime.slice(0, 2));
    const close = Number(businessHours.endTime.slice(0, 2));
    const isHoliday = holidays.some((h) => {
      const wallDate = new Date(cursor.getTime() - 6 * 3600_000);
      return h.date === wallDate.toISOString().slice(0, 10);
    });
    const enabled = businessHours.days.includes(dayKey);
    if (enabled && !isHoliday && wallHour >= open && wallHour < close) {
      return false;
    }
    cursor.setUTCHours(cursor.getUTCHours() + 1);
  }
  return true;
}

/** Hasta 3 huecos alternativos para la sala tras el conflicto. */
function computeSuggestions(roomId, conflictStart, conflictEnd) {
  const durationMs = Date.parse(conflictEnd) - Date.parse(conflictStart);
  const suggestions = [];
  let candidateStart = new Date(Date.parse(conflictEnd));
  const closeHour = Number(businessHours.endTime.slice(0, 2));
  const isoMinuteOf = (d) => d.toISOString().slice(0, 19) + 'Z';
  for (let i = 0; i < 6 && suggestions.length < 3; i += 1) {
    const candidateEnd = new Date(candidateStart.getTime() + durationMs);
    const startHour = (candidateStart.getUTCHours() + 24 - 6) % 24;
    const endHour = (candidateEnd.getUTCHours() + 24 - 6) % 24;
    if (startHour >= 8 && endHour <= closeHour) {
      // Comparación numérica: los candidatos traen '.000Z' y la comparación
      // lexicográfica con 'Z' de precisión de minuto falla en el borde.
      const clash = bookings.some(
        (b) =>
          b.roomId === roomId &&
          b.status === 'confirmed' &&
          overlaps(candidateStart.getTime(), candidateEnd.getTime(), Date.parse(b.startTime), Date.parse(b.endTime)),
      );
      if (!clash) {
        suggestions.push({ start: isoMinuteOf(candidateStart), end: isoMinuteOf(candidateEnd) });
      }
      candidateStart = new Date(candidateStart.getTime() + durationMs + 30 * 60_000);
    } else {
      candidateStart = new Date(candidateStart.getTime() + 3600_000);
    }
  }
  return suggestions;
}

function paginate(items, query, defaultSize) {
  const page = Math.max(Number(query.get('page') ?? 1), 1);
  const pageSize = Math.min(Math.max(Number(query.get('pageSize') ?? defaultSize), 1), 100);
  return {
    page,
    pageSize,
    total: items.length,
    items: items.slice((page - 1) * pageSize, page * pageSize),
  };
}

// ---------- Servidor ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const path = url.pathname;
  const method = req.method ?? 'GET';
  const body = method === 'POST' || method === 'PUT' || method === 'DELETE' ? await readBody(req) : {};

  // Salud (pública)
  if (path === '/health' || path === '/health/live' || path === '/health/ready') {
    return send(res, 200, { status: 'ok' });
  }

  // ---- Auth (pública) ----
  if (path === '/auth/login' && method === 'POST') {
    if (!body || typeof body !== 'object') return sendProblem(res, problem(400, 'Bad Request', 'Cuerpo inválido'));
    const identifier = body.email ?? body.employeeId;
    const user = Object.values(users).find(
      (u) => u.email === identifier || u.employeeId === identifier,
    );
    if (!user || user.password !== body.password) {
      return sendProblem(res, problem(401, 'Unauthorized', 'Authentication failed'));
    }
    return send(res, 200, makeTokens(user));
  }

  if (path === '/auth/refresh' && method === 'POST') {
    const userId = body?.refreshToken ? refreshTokens.get(body.refreshToken) : undefined;
    if (!userId) {
      return sendProblem(res, problem(401, 'Unauthorized', 'Authentication failed'));
    }
    refreshTokens.delete(body.refreshToken); // rotación: un solo uso
    return send(res, 200, makeTokens(users[userId]));
  }

  // ---- A partir de aquí: autenticación Bearer ----
  const auth = authenticate(req);
  if (!auth) return sendProblem(res, problem(401, 'Unauthorized', 'Authentication failed'));

  // Salas
  if (path === '/rooms' && method === 'GET') {
    const { items, page, pageSize, total } = paginate(rooms, url.searchParams, 20);
    return send(res, 200, { rooms: items, page, pageSize, total });
  }

  // Disponibilidad: debe evaluarse ANTES que /rooms/:roomId (que capturaría
  // 'availability' como si fuera un ID de sala).
  if (path === '/rooms/availability' && method === 'GET') {
    const start = url.searchParams.get('start');
    const end = url.searchParams.get('end');
    if (!start || !end || Number.isNaN(Date.parse(start)) || Date.parse(end) <= Date.parse(start)) {
      return sendProblem(res, problem(400, 'Bad Request', 'Rango inválido.'));
    }
    if (rangeFullyOutside(start, end)) {
      return sendProblem(res, problem(400, 'Outside Hours', 'El rango consultado está íntegramente fuera del horario laboral o en festivo.'));
    }
    const entries = rooms
      .filter((r) => r.status === 'active')
      .map((room) => {
        const conflict = bookings.find(
          (b) => b.roomId === room.roomId && b.status === 'confirmed' && overlaps(start, end, b.startTime, b.endTime),
        );
        if (!conflict) return { roomId: room.roomId, available: true, room };
        return {
          roomId: room.roomId,
          available: false,
          room,
          conflictingBooking: { bookingId: conflict.bookingId, roomId: room.roomId, startTime: conflict.startTime, endTime: conflict.endTime },
          alternatives: computeSuggestions(room.roomId, conflict.startTime, conflict.endTime),
        };
      });
    return send(res, 200, entries);
  }

  let m = /^\/rooms\/([A-Za-z0-9-]+)$/.exec(path);
  if (m) {
    const room = rooms.find((r) => r.roomId === m[1] && r.status === 'active');
    if (method === 'GET') {
      if (!room) return sendProblem(res, problem(404, 'Not Found', 'Sala inexistente o desactivada.'));
      return send(res, 200, room);
    }
    if (method === 'POST') {
      return sendProblem(res, problem(404, 'Not Found', 'Ruta no disponible.'));
    }
    if (method === 'PUT' && auth.role === 'admin') {
      if (!room) return sendProblem(res, problem(404, 'Not Found', 'Sala inexistente o desactivada.'));
      Object.assign(room, body);
      return send(res, 200, room);
    }
    if (method === 'DELETE' && auth.role === 'admin') {
      if (!room) return sendProblem(res, problem(404, 'Not Found', 'Sala no activa.'));
      const now = new Date().toISOString();
      const blocking = bookings.filter((b) => b.roomId === room.roomId && b.status === 'confirmed' && b.endTime > now);
      if (blocking.length > 0) {
        return sendProblem(res, problem(409, 'Room Deactivation Blocked', 'La sala tiene reservas que aún no han terminado.', {
          blockingBookings: blocking.map((b) => ({ bookingId: b.bookingId, startTime: b.startTime, endTime: b.endTime })),
        }));
      }
      room.status = 'deactivated';
      return send(res, 200, { roomId: room.roomId, status: 'deactivated' });
    }
  }

  if (path === '/rooms' && method === 'POST' && auth.role === 'admin') {
    if (rooms.some((r) => r.status === 'active' && r.name.toLowerCase() === String(body.name ?? '').toLowerCase())) {
      return sendProblem(res, problem(409, 'Conflict', 'Room name already exists'));
    }
    const created = {
      roomId: `66666666-6666-4666-8666-${String(rooms.length + 1).padStart(12, '0')}`,
      name: body.name,
      capacity: Number(body.capacity),
      location: body.location,
      status: 'active',
    };
    rooms.push(created);
    return send(res, 201, created);
  }

  // Reservas (rate limit simulado: se omite el contador, contrato conservado)
  if (path === '/bookings' && method === 'POST') {
    if (!req.headers['idempotency-key']) {
      return sendProblem(res, problem(400, 'Bad Request', 'Idempotency-Key requerida.'));
    }
    const key = req.headers['idempotency-key'];
    const replay = bookings.find((b) => b.idempotencyKey === key);
    if (replay) {
      if (replay.roomId !== body.roomId || replay.startTime !== body.startTime || replay.endTime !== body.endTime) {
        return sendProblem(res, problem(409, 'Conflict', 'Idempotency-Key usada con un payload distinto.'));
      }
      return send(res, 200, replay);
    }
    const room = rooms.find((r) => r.roomId === body.roomId && r.status === 'active');
    if (!room) return sendProblem(res, problem(404, 'Not Found', 'Sala inexistente o inactiva.'));
    if (Number.isNaN(Date.parse(body.startTime)) || Date.parse(body.endTime) <= Date.parse(body.startTime) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00(\.\d{3})?Z$/.test(body.startTime)) {
      return sendProblem(res, problem(400, 'Bad Request', 'Rango inválido.'));
    }
    if (rangeFullyOutside(body.startTime, body.endTime)) {
      return sendProblem(res, problem(400, 'Outside Hours', 'La franja solicitada está fuera del horario laboral o en festivo.'));
    }
    const conflict = bookings.find(
      (b) => b.roomId === room.roomId && b.status === 'confirmed' && overlaps(body.startTime, body.endTime, b.startTime, b.endTime),
    );
    if (conflict) {
      return sendProblem(res, problem(409, 'Booking Overlap', 'La sala ya tiene una reserva que se solapa.', {
        conflictingBooking: { bookingId: conflict.bookingId, roomId: room.roomId, startTime: conflict.startTime, endTime: conflict.endTime },
        suggestions: computeSuggestions(room.roomId, conflict.startTime, conflict.endTime),
      }));
    }
    const created = {
      bookingId: `b-new-${bookingSeq++}`,
      roomId: room.roomId,
      userId: auth.userId,
      startTime: body.startTime,
      endTime: body.endTime,
      status: 'confirmed',
      idempotencyKey: key,
      cancellationReason: null,
      createdAt: new Date().toISOString().slice(0, 19) + 'Z',
    };
    bookings.push(created);
    auditLog.unshift({
      auditId: `a-new-${bookingSeq++}`,
      userId: auth.userId,
      action: 'BookingCreated',
      roomId: room.roomId,
      startTime: created.startTime,
      endTime: created.endTime,
      timestamp: created.createdAt,
      idempotencyKey: key,
    });
    return send(res, 201, created);
  }

  if (path === '/bookings' && method === 'GET') {
    let list = bookings;
    if (auth.role !== 'employee' || url.searchParams.get('userId')) {
      const userId = url.searchParams.get('userId');
      if (userId && auth.role === 'employee' && userId !== auth.userId) {
        return sendProblem(res, problem(403, 'Forbidden', 'Forbidden — Insufficient permissions'));
      }
      if (userId) list = list.filter((b) => b.userId === userId);
      else if (auth.role === 'employee') list = list.filter((b) => b.userId === auth.userId);
    } else {
      list = list.filter((b) => b.userId === auth.userId);
    }
    list = [...list].sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
    const { items, page, pageSize, total } = paginate(list, url.searchParams, 20);
    return send(res, 200, { bookings: items, pagination: { page, pageSize, total } });
  }

  m = /^\/bookings\/([A-Za-z0-9-]+)$/.exec(path);
  if (m) {
    const booking = bookings.find((b) => b.bookingId === m[1]);
    if (!booking) return sendProblem(res, problem(404, 'Not Found', 'Reserva inexistente.'));
    if (method === 'GET') {
      if (booking.userId !== auth.userId && auth.role !== 'admin') {
        return sendProblem(res, problem(403, 'Forbidden', 'Forbidden — Insufficient permissions'));
      }
      return send(res, 200, booking);
    }
    if (method === 'DELETE') {
      if (booking.userId !== auth.userId && auth.role !== 'admin') {
        return sendProblem(res, problem(403, 'Forbidden', 'Forbidden — Insufficient permissions'));
      }
      if (booking.status !== 'cancelled') {
        booking.status = 'cancelled';
        booking.cancellationReason = body?.reason ?? null;
        auditLog.unshift({
          auditId: `a-new-${bookingSeq++}`,
          userId: booking.userId,
          action: 'BookingCancelled',
          roomId: booking.roomId,
          startTime: booking.startTime,
          endTime: booking.endTime,
          timestamp: new Date().toISOString().slice(0, 19) + 'Z',
          cancelledBy: auth.userId,
          ...(body?.reason ? { reason: body.reason } : {}),
        });
      }
      return send(res, 200, booking); // repetida: no-op idempotente
    }
  }

  // Configuración
  if (path === '/config/business-hours' && method === 'GET') return send(res, 200, businessHours);
  if (path === '/config/business-hours' && method === 'PUT' && auth.role === 'admin') {
    businessHours = body;
    return send(res, 200, businessHours);
  }

  if (path === '/config/business-hours/holidays') {
    const date = url.searchParams.get('date');
    if (method === 'GET') return send(res, 200, { holidays });
    if (method === 'POST' && auth.role === 'admin') {
      const existing = holidays.find((h) => h.date === body.date);
      if (existing) existing.name = body.name;
      else holidays.push({ date: body.date, name: body.name });
      return send(res, 201, { date: body.date, name: body.name });
    }
    if (method === 'PUT' && auth.role === 'admin') {
      const existing = holidays.find((h) => h.date === date);
      if (!existing) return sendProblem(res, problem(404, 'Not Found', 'Festivo inexistente.'));
      existing.name = body.name;
      return send(res, 200, existing);
    }
    if (method === 'DELETE' && auth.role === 'admin') {
      const index = holidays.findIndex((h) => h.date === date);
      if (index >= 0) holidays.splice(index, 1);
      return send(res, 204);
    }
  }

  if (path === '/config/rate-limit' && method === 'GET') return send(res, 200, rateLimit);
  if (path === '/config/rate-limit' && method === 'PUT' && auth.role === 'admin') {
    rateLimit = body;
    return send(res, 200, rateLimit);
  }

  // Auditoría (solo admin)
  if (path === '/audit' && method === 'GET') {
    if (auth.role !== 'admin') {
      return sendProblem(res, problem(403, 'Forbidden', 'Forbidden — Insufficient permissions'));
    }
    let list = auditLog;
    const action = url.searchParams.get('action');
    const userId = url.searchParams.get('userId');
    if (action) list = list.filter((e) => e.action === action);
    if (userId) list = list.filter((e) => e.userId === userId || e.cancelledBy === userId);
    const { items, page, pageSize, total } = paginate(list, url.searchParams, 50);
    return send(res, 200, { entries: items, pagination: { page, pageSize, total } });
  }

  return sendProblem(res, problem(404, 'Not Found', 'Recurso no encontrado.'));
});

server.listen(PORT, () => {
  console.log(`[mock-api] contrato en memoria escuchando en http://localhost:${PORT} (solo validación visual)`);
});
