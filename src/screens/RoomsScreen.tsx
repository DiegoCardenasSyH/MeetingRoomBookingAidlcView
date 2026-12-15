import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ApiError } from '../api/client';
import { getAvailability, listRooms } from '../api/endpoints';
import { loadBusinessHours, loadHolidays } from '../api/reference';
import { Badge, Button, CalendarGrid, Pagination, Skeleton } from '../components';
import { useToast } from '../components/Toast';
import {
  buildDayGrid,
  generateDaySlots,
  shiftDateISO,
  todayISO,
  type CalendarRow,
  type TimeSlot,
} from '../domain/calendar';
import { dayStartUtc } from '../domain/serializers';
import type { AvailabilityResult, BusinessHoursConfig, Holiday, Room } from '../domain/types';
import { BookingModal } from './BookingModal';

const ROOMS_PAGE_SIZE = 20;
const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * E2/E3 — Rooms and availability (FR2.1-FR2.2, FR3.1-FR3.4; decision Q4):
 * left pane with the paginated room catalog, right pane with the day-view
 * calendar (room rows x 30-minute columns within business hours).
 *
 * Data source: the documented availability endpoint answers per room for a
 * queried window; the grid issues one availability query per 30-minute slot
 * of the visible day (the endpoint returns every room per call, availability
 * routes are not rate-limited, and each answer's 2 s budget bounds its own
 * fan-out). Cells therefore reflect the real per-slot occupancy.
 */
export function RoomsScreen({ withBookingModal = false }: { withBookingModal?: boolean }): JSX.Element {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const selectedDate = searchParams.get('date') ?? todayISO();

  const [rooms, setRooms] = useState<Room[]>([]);
  const [roomsPage, setRoomsPage] = useState(1);
  const [roomsTotal, setRoomsTotal] = useState(0);
  const [roomsLoading, setRoomsLoading] = useState(true);

  const [businessHours, setBusinessHours] = useState<BusinessHoursConfig | null>(null);
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [configLoading, setConfigLoading] = useState(true);

  const [grid, setGrid] = useState<CalendarRow[]>([]);
  const [calendarLoading, setCalendarLoading] = useState(true);
  const [calendarNotice, setCalendarNotice] = useState<'outside-hours' | 'no-rooms' | null>(null);

  // --- Room catalog (left pane, FR2.1) -------------------------------------
  useEffect(() => {
    let alive = true;
    setRoomsLoading(true);
    listRooms(roomsPage, ROOMS_PAGE_SIZE)
      .then((response) => {
        if (!alive) return;
        setRooms(response.rooms);
        setRoomsTotal(response.total);
        setRoomsLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setRoomsLoading(false);
        showToast({ type: 'error', message: 'Failed to load rooms' });
      });
    return () => {
      alive = false;
    };
  }, [roomsPage, showToast]);

  // --- Business hours + holidays (reference data) --------------------------
  useEffect(() => {
    let alive = true;
    Promise.all([loadBusinessHours(), loadHolidays()])
      .then(([config, holidayList]) => {
        if (!alive) return;
        setBusinessHours(config);
        setHolidays(holidayList);
        setConfigLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setConfigLoading(false);
        showToast({ type: 'error', message: 'Failed to load configuration' });
      });
    return () => {
      alive = false;
    };
  }, [showToast]);

  // --- Availability per 30-minute slot (FR3.1-FR3.2) -----------------------
  useEffect(() => {
    if (!businessHours || configLoading) {
      return;
    }
    const daySlots = generateDaySlots(businessHours, selectedDate, holidays);
    if (daySlots.length === 0) {
      setGrid([]);
      setCalendarLoading(false);
      setCalendarNotice('outside-hours');
      return;
    }
    let alive = true;
    setCalendarLoading(true);
    setCalendarNotice(null);
    Promise.all(daySlots.map((slot) => getAvailability(slot.start, slot.end)))
      .then((results) => {
        if (!alive) return;
        const availabilityBySlot = new Map<string, AvailabilityResult[]>();
        daySlots.forEach((slot, index) => {
          availabilityBySlot.set(slot.start, results[index] ?? []);
        });
        // The availability answers carry the active rooms; the first slot's
        // answer is the authoritative active-room list for the grid rows.
        const activeRooms = (results[0] ?? []).map((answer) => answer.room);
        if (activeRooms.length === 0) {
          setGrid([]);
          setCalendarNotice('no-rooms');
        } else {
          setGrid(
            buildDayGrid({
              rooms: activeRooms,
              slots: daySlots,
              availabilityBySlot,
              now: new Date().toISOString(),
            }),
          );
        }
        setCalendarLoading(false);
      })
      .catch((cause) => {
        if (!alive) return;
        setCalendarLoading(false);
        if (cause instanceof ApiError && cause.status === 400) {
          // FR3.2: Outside Hours (day without business hours or holiday).
          setCalendarNotice('outside-hours');
          return;
        }
        if (cause instanceof ApiError && cause.status === 503) {
          showToast({ type: 'error', message: 'Availability service is temporarily unavailable' });
          return;
        }
        showToast({ type: 'error', message: 'Failed to load availability' });
      });
    return () => {
      alive = false;
    };
  }, [businessHours, holidays, configLoading, selectedDate, showToast]);

  const setDate = (date: string): void => {
    const next = new URLSearchParams(searchParams);
    next.set('date', date);
    setSearchParams(next, { replace: true });
  };

  /** Month/year selector keeps the day-of-month clamped to the month length. */
  const setMonthYear = (year: number, monthIndex: number): void => {
    const current = dayStartUtc(selectedDate);
    const target = new Date(Date.UTC(year, monthIndex, 1));
    target.setUTCMonth(monthIndex);
    const maxDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
    target.setUTCDate(Math.min(current.getUTCDate(), maxDay));
    setDate(target.toISOString().slice(0, 10));
  };

  const openBookingModal = (roomId?: string, slot?: TimeSlot): void => {
    const next = new URLSearchParams(searchParams);
    if (roomId) {
      next.set('roomId', roomId);
    }
    if (slot) {
      next.set('start', slot.start);
    }
    navigate(`/bookings/new?${next.toString()}`);
  };

  const modalRoom = useMemo(() => {
    const roomId = searchParams.get('roomId');
    if (!withBookingModal || !roomId) {
      return null;
    }
    return rooms.find((room) => room.roomId === roomId) ?? null;
  }, [withBookingModal, searchParams, rooms]);

  return (
    <div className="flex gap-6">
      {/* Left pane: room list (FR2.1-FR2.2) */}
      <section aria-label="Rooms" className="w-[30%] shrink-0">
        <h1 className="mb-4 text-xl font-semibold text-gray-900">Rooms</h1>
        {roomsLoading ? (
          <div className="flex flex-col gap-3" data-testid="rooms-loading">
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
            <Skeleton className="h-24" />
          </div>
        ) : rooms.length === 0 ? (
          <p data-testid="rooms-empty" className="rounded-lg border border-dashed border-gray-300 p-6 text-center text-sm text-secondary">
            No rooms configured
          </p>
        ) : (
          <>
            <ul className="flex flex-col gap-3">
              {rooms.map((room) => (
                <li
                  key={room.roomId}
                  data-testid={`room-card-${room.roomId}`}
                  className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-gray-900">{room.name}</span>
                    <Badge kind="capacity" label={`${room.capacity}`} />
                  </div>
                  <p className="mt-1 text-sm text-secondary">{room.location}</p>
                  <Button
                    size="sm"
                    className="mt-3"
                    testId={`book-room-${room.roomId}`}
                    onClick={() => openBookingModal(room.roomId)}
                  >
                    Book
                  </Button>
                </li>
              ))}
            </ul>
            <Pagination page={roomsPage} pageSize={ROOMS_PAGE_SIZE} total={roomsTotal} onPageChange={setRoomsPage} />
          </>
        )}
      </section>

      {/* Right pane: day-view availability calendar (FR3.1-FR3.3) */}
      <section aria-label="Availability" className="min-w-0 flex-1">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-gray-900" data-testid="calendar-date-label">
            {selectedDate} (UTC)
          </h2>
          <div className="flex items-center gap-2">
            <Button variant="secondary" size="sm" testId="date-prev" onClick={() => setDate(shiftDateISO(selectedDate, -1))}>
              ‹ Prev
            </Button>
            <Button variant="secondary" size="sm" testId="date-today" onClick={() => setDate(todayISO())}>
              Today
            </Button>
            <Button variant="secondary" size="sm" testId="date-next" onClick={() => setDate(shiftDateISO(selectedDate, 1))}>
              Next ›
            </Button>
            <SelectMonthYear dateISO={selectedDate} onChange={setMonthYear} />
          </div>
        </div>

        {configLoading || calendarLoading ? (
          <Skeleton testId="calendar-loading" className="h-96" />
        ) : calendarNotice === 'outside-hours' ? (
          <p
            data-testid="calendar-outside-hours"
            className="rounded-lg border border-dashed border-gray-300 p-10 text-center text-sm text-secondary"
          >
            No business hours on this day (outside the schedule or a holiday).
          </p>
        ) : calendarNotice === 'no-rooms' || grid.length === 0 ? (
          <p
            data-testid="calendar-empty"
            className="rounded-lg border border-dashed border-gray-300 p-10 text-center text-sm text-secondary"
          >
            No rooms configured
          </p>
        ) : (
          <CalendarGrid
            caption={`Room availability for ${selectedDate}`}
            rows={grid}
            onFreeCellClick={(row, cellStart, cellEnd) =>
              openBookingModal(row.room.roomId, { start: cellStart, end: cellEnd })
            }
          />
        )}
      </section>

      {/* E4: booking modal over the rooms screen */}
      {modalRoom && businessHours ? (
        <BookingModal
          room={modalRoom}
          date={selectedDate}
          initialStart={searchParams.get('start') ?? undefined}
          businessHours={businessHours}
          onClose={() => {
            const next = new URLSearchParams(searchParams);
            next.delete('roomId');
            next.delete('start');
            setSearchParams(next, { replace: true });
          }}
        />
      ) : null}
    </div>
  );
}

/** Month/year navigation of the calendar header (mockup E2/E3). */
function SelectMonthYear({
  dateISO,
  onChange,
}: {
  dateISO: string;
  onChange: (year: number, monthIndex: number) => void;
}): JSX.Element {
  const current = dayStartUtc(dateISO);
  const year = current.getUTCFullYear();
  const monthIndex = current.getUTCMonth();
  const years = useMemo(() => {
    const list: number[] = [];
    for (let offset = -2; offset <= 2; offset++) {
      list.push(year + offset);
    }
    return list;
  }, [year]);
  return (
    <div className="flex items-center gap-1" data-testid="month-year-select">
      <select
        aria-label="Month"
        data-testid="select-month"
        value={monthIndex}
        onChange={(event) => onChange(year, Number(event.target.value))}
        className="h-8 rounded-md border border-gray-300 bg-white px-2 text-sm"
      >
        {MONTHS.map((month, index) => (
          <option key={month} value={index}>
            {month}
          </option>
        ))}
      </select>
      <select
        aria-label="Year"
        data-testid="select-year"
        value={year}
        onChange={(event) => onChange(Number(event.target.value), monthIndex)}
        className="h-8 rounded-md border border-gray-300 bg-white px-2 text-sm"
      >
        {years.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
    </div>
  );
}
