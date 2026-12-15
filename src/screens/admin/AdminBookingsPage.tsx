import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { listBookings } from '../../api/endpoints';
import { loadRoomCatalog } from '../../api/reference';
import { Badge, Button, Pagination, Select, Skeleton, Table, type Column } from '../../components';
import { useToast } from '../../components/Toast';
import type { Booking, BookingListResponse, Room } from '../../domain/types';
import { bookingDateLabel, bookingDisplayStatus, timeRangeLabel } from '../bookingDisplay';
import { CancelBookingModal } from '../CancelBookingModal';

const PAGE_SIZE = 50;

/**
 * A4 — All bookings (FR6.1-FR6.2; decision Q6): 50/page table with
 * User/Room/Date/Time Range/Status. The user filter delegates to the server
 * (GET /bookings?userId=); room, date and status filters apply client-side
 * over the loaded page (documented limitation — the API supports only the
 * userId server-side filter, and no users directory endpoint exists, so the
 * user filter takes a pasted userId). Admin can cancel any booking,
 * including ones already started.
 */
export function AdminBookingsPage(): JSX.Element {
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [userIdFilter, setUserIdFilter] = useState('');
  const [appliedUserId, setAppliedUserId] = useState('');
  const [data, setData] = useState<BookingListResponse | null>(null);
  const [roomMap, setRoomMap] = useState<Map<string, Room> | null>(null);
  const [loading, setLoading] = useState(true);
  const [roomFilter, setRoomFilter] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [cancelTarget, setCancelTarget] = useState<Booking | null>(null);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.all([
      listBookings({
        userId: appliedUserId || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
      loadRoomCatalog(),
    ])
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
  }, [page, appliedUserId, showToast]);

  const rows = useMemo(() => {
    const bookings = data?.bookings ?? [];
    return bookings.filter((booking) => {
      if (roomFilter && booking.roomId !== roomFilter) {
        return false;
      }
      if (dateFilter && bookingDateLabel(booking) !== dateFilter) {
        return false;
      }
      if (statusFilter && booking.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }, [data, roomFilter, dateFilter, statusFilter]);

  const columns: Array<Column<Booking>> = [
    { key: 'user', header: 'User', render: (booking) => <span data-testid={`user-${booking.bookingId}`}>{booking.userId}</span> },
    {
      key: 'room',
      header: 'Room',
      render: (booking) => roomMap?.get(booking.roomId)?.name ?? booking.roomId,
    },
    { key: 'date', header: 'Date', render: (booking) => bookingDateLabel(booking) },
    { key: 'time', header: 'Time Range', render: (booking) => timeRangeLabel(booking) },
    {
      key: 'status',
      header: 'Status',
      render: (booking) => {
        const status = bookingDisplayStatus(booking);
        const kind = status === 'Cancelled' ? 'cancelled' : status === 'Upcoming' ? 'upcoming' : 'past';
        return <Badge kind={kind} label={status} />;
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
            testId={`admin-view-booking-${booking.bookingId}`}
            onClick={() => navigate(`/bookings/${booking.bookingId}`)}
          >
            View
          </Button>
          {booking.status === 'confirmed' ? (
            <Button
              variant="ghost"
              size="sm"
              testId={`admin-cancel-booking-${booking.bookingId}`}
              onClick={() => setCancelTarget(booking)}
            >
              Cancel
            </Button>
          ) : null}
        </div>
      ),
    },
  ];

  if (loading) {
    return (
      <div className="flex flex-col gap-3" data-testid="admin-bookings-loading">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-gray-900">All bookings</h1>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
          setAppliedUserId(userIdFilter.trim());
        }}
      >
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">User ID (server filter)</span>
          <input
            data-testid="filter-user"
            placeholder="userId (UUID)"
            value={userIdFilter}
            onChange={(event) => setUserIdFilter(event.target.value)}
            className="h-9 w-64 rounded-md border border-gray-300 px-3"
            aria-describedby="filter-user-helper"
          />
          <span id="filter-user-helper" className="text-xs text-gray-500">
            Sent to the API as ?userId= (no users directory endpoint exists).
          </span>
        </label>
        <Button variant="secondary" size="sm" type="submit" testId="apply-user-filter">
          Apply user filter
        </Button>
        <div className="w-48">
          <Select
            label="Room (client filter)"
            testId="filter-room"
            value={roomFilter}
            onChange={setRoomFilter}
            options={[{ value: '', label: 'All rooms' }, ...(roomMap ? [...roomMap.values()].map((room) => ({ value: room.roomId, label: room.name })) : [])]}
          />
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">Date (client filter)</span>
          <input
            data-testid="filter-date"
            type="date"
            value={dateFilter}
            onChange={(event) => setDateFilter(event.target.value)}
            className="h-9 rounded-md border border-gray-300 px-3"
          />
        </label>
        <div className="w-44">
          <Select
            label="Status (client filter)"
            testId="filter-status"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: '', label: 'All statuses' },
              { value: 'confirmed', label: 'Confirmed' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
          />
        </div>
      </form>
      <Table
        caption="All bookings"
        columns={columns}
        rows={rows}
        rowKey={(booking) => booking.bookingId}
        emptyState={<p className="text-sm text-secondary">No bookings found for this page.</p>}
      />
      {data ? (
        <Pagination page={data.pagination.page} pageSize={data.pagination.pageSize} total={data.pagination.total} onPageChange={setPage} />
      ) : null}
      {cancelTarget ? (
        <CancelBookingModal
          booking={cancelTarget}
          roomName={roomMap?.get(cancelTarget.roomId)?.name ?? cancelTarget.roomId}
          onClose={() => setCancelTarget(null)}
          onCancelled={() => {
            setCancelTarget(null);
            // Refresh the current page after the admin override.
            listBookings({ userId: appliedUserId || undefined, page, pageSize: PAGE_SIZE })
              .then((fresh) => setData(fresh))
              .catch(() => showToast({ type: 'error', message: 'Failed to load bookings' }));
          }}
        />
      ) : null}
    </div>
  );
}
