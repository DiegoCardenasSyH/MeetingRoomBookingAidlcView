import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listBookings } from '../api/endpoints';
import { loadRoomCatalog } from '../api/reference';
import { Badge, Button, Pagination, Skeleton, Table, type Column } from '../components';
import { useToast } from '../components/Toast';
import type { Booking, BookingListResponse, Room } from '../domain/types';
import {
  bookingDateLabel,
  bookingDisplayStatus,
  isCancellableByOwner,
  timeRangeLabel,
} from './bookingDisplay';
import { CancelBookingModal } from './CancelBookingModal';

const PAGE_SIZE = 20;

/**
 * E5 — My bookings (FR5.1, FR5.2, FR5.5): paginated table (20/page) with
 * Room/Date/Time Range/Status/Actions; View opens E6; Cancel (upcoming only)
 * opens E7; empty state links to /rooms. Column ordering is client-side
 * over the loaded page (ASM5).
 */
export function MyBookingsPage(): JSX.Element {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<BookingListResponse | null>(null);
  const [roomMap, setRoomMap] = useState<Map<string, Room> | null>(null);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([listBookings({ page, pageSize: PAGE_SIZE }), loadRoomCatalog()])
      .then(([bookingList, rooms]) => {
        if (!alive) return;
        setData(bookingList);
        setRoomMap(rooms);
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setLoading(false);
        showToast({ type: 'error', message: 'Failed to load bookings' });
      });
    return () => {
      alive = false;
    };
  }, [page, reloadKey, showToast]);

  const roomName = useCallback(
    (booking: Booking): string => roomMap?.get(booking.roomId)?.name ?? booking.roomId,
    [roomMap],
  );

  const sortedRows = useMemo(() => {
    const bookings = data?.bookings ?? [];
    if (!sort) {
      return bookings;
    }
    const direction = sort.direction === 'asc' ? 1 : -1;
    const value = (booking: Booking): string | number => {
      switch (sort.key) {
        case 'room':
          return roomName(booking);
        case 'time':
          return booking.startTime;
        case 'date':
        default:
          return booking.startTime;
      }
    };
    return [...bookings].sort((a, b) => {
      const left = value(a);
      const right = value(b);
      if (left < right) return -direction;
      if (left > right) return direction;
      return 0;
    });
  }, [data, sort, roomName]);

  const columns: Array<Column<Booking>> = useMemo(
    () => [
      {
        key: 'room',
        header: 'Room',
        sortable: true,
        sortValue: (booking) => roomName(booking),
        render: (booking) => <span data-testid={`booking-room-${booking.bookingId}`}>{roomName(booking)}</span>,
      },
      {
        key: 'date',
        header: 'Date',
        sortable: true,
        sortValue: (booking) => booking.startTime,
        render: (booking) => bookingDateLabel(booking),
      },
      {
        key: 'time',
        header: 'Time Range',
        sortable: true,
        sortValue: (booking) => booking.startTime,
        render: (booking) => timeRangeLabel(booking),
      },
      {
        key: 'status',
        header: 'Status',
        render: (booking) => {
          const status = bookingDisplayStatus(booking);
          const kind =
            status === 'Cancelled' ? 'cancelled' : status === 'Upcoming' ? 'upcoming' : 'past';
          return <Badge kind={kind} label={status} testId={`booking-status-${booking.bookingId}`} />;
        },
      },
      {
        key: 'actions',
        header: 'Actions',
        render: (booking) => (
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              testId={`view-booking-${booking.bookingId}`}
              onClick={() => navigate(`/bookings/${booking.bookingId}`)}
            >
              View
            </Button>
            {isCancellableByOwner(booking) ? (
              <Button
                variant="ghost"
                size="sm"
                testId={`cancel-booking-${booking.bookingId}`}
                onClick={() => setCancelTarget(booking)}
              >
                Cancel
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [roomName, navigate],
  );

  if (loading) {
    return (
      <div className="flex flex-col gap-3" data-testid="bookings-loading">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-gray-900">My Bookings</h1>
      <Table
        caption="Your Bookings"
        columns={columns}
        rows={sortedRows}
        rowKey={(booking) => booking.bookingId}
        sort={sort}
        onSortChange={(key) =>
          setSort((current) =>
            current?.key === key
              ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
              : { key, direction: 'asc' },
          )
        }
        emptyState={
          <>
            <p data-testid="bookings-empty" className="text-sm text-secondary">
              No bookings yet. Book your first room!
            </p>
            <Button testId="bookings-empty-cta" onClick={() => navigate('/rooms')}>
              Browse rooms
            </Button>
          </>
        }
      />
      {data ? (
        <Pagination page={data.pagination.page} pageSize={data.pagination.pageSize} total={data.pagination.total} onPageChange={setPage} />
      ) : null}
      {cancelTarget ? (
        <CancelBookingModal
          booking={cancelTarget}
          roomName={roomName(cancelTarget)}
          onClose={() => setCancelTarget(null)}
          onCancelled={() => {
            setCancelTarget(null);
            setPage(1);
            // FR3.4/AC5.1.3: the list refreshes immediately after cancelling.
            setReloadKey((key) => key + 1);
          }}
        />
      ) : null}
    </div>
  );
}
