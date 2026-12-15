import { useEffect, useState } from 'react';
import { createRoom, deactivateRoom, listRooms, updateRoom } from '../../api/endpoints';
import { invalidateReferenceData } from '../../api/reference';
import { ApiError } from '../../api/client';
import { Badge, Button, Modal, Pagination, Skeleton, Table, type Column } from '../../components';
import { useToast } from '../../components/Toast';
import type { BookingRef, Room, RoomListResponse, RoomStatus } from '../../domain/types';

const PAGE_SIZE = 20;

/**
 * A2/A3 — Admin room management (FR2.3-FR2.5): sortable/filterable/paginated
 * table, inline edit (PUT /rooms/{id}), deactivation with a confirmation
 * modal that lists blockingBookings[] on 409, and room creation through the
 * add modal (POST /rooms) with inline 400 errors and 409 duplicates.
 */
export function AdminRoomsPage(): JSX.Element {
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<RoomListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
  const [nameFilter, setNameFilter] = useState('');
  const [editing, setEditing] = useState<Room | null>(null);
  const [deactivating, setDeactivating] = useState<Room | null>(null);
  const [blockingBookings, setBlockingBookings] = useState<BookingRef[] | null>(null);
  const [addOpen, setAddOpen] = useState(false);

  const refresh = (pageForRefresh: number): void => {
    listRooms(pageForRefresh, PAGE_SIZE)
      .then((response) => setData(response))
      .catch(() => showToast({ type: 'error', message: 'Failed to load rooms' }));
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    listRooms(page, PAGE_SIZE)
      .then((response) => {
        if (!alive) return;
        setData(response);
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setLoading(false);
        showToast({ type: 'error', message: 'Failed to load rooms' });
      });
    return () => {
      alive = false;
    };
  }, [page, showToast]);

  const rows = filterAndSort(data?.rooms ?? [], nameFilter, sort);

  const handleSaved = (message: string): void => {
    showToast({ type: 'success', message });
    setEditing(null);
    invalidateReferenceData();
    refresh(page);
  };

  const handleDeactivated = (): void => {
    showToast({ type: 'success', message: 'Room deactivated' });
    setDeactivating(null);
    invalidateReferenceData();
    refresh(page);
  };

  const columns: Array<Column<Room>> = [
    {
      key: 'name',
      header: 'Name',
      sortable: true,
      sortValue: (room) => room.name,
      render: (room) => room.name,
    },
    { key: 'capacity', header: 'Capacity', sortable: true, sortValue: (room) => room.capacity, render: (room) => String(room.capacity) },
    { key: 'location', header: 'Location', render: (room) => room.location },
    {
      key: 'status',
      header: 'Status',
      render: (room) => (
        <Badge kind={room.status === 'active' ? 'available' : 'cancelled'} label={room.status === 'active' ? 'Active' : 'Inactive'} />
      ),
    },
    {
      key: 'actions',
      header: 'Actions',
      render: (room) =>
        editing?.roomId === room.roomId ? null : (
          <div className="flex gap-2">
            <Button variant="ghost" size="sm" testId={`edit-room-${room.roomId}`} onClick={() => setEditing(room)}>
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              testId={`deactivate-room-${room.roomId}`}
              onClick={() => setDeactivating(room)}
            >
              Deactivate
            </Button>
          </div>
        ),
    },
  ];

  if (loading) {
    return (
      <div className="flex flex-col gap-3" data-testid="admin-rooms-loading">
        <Skeleton className="h-10" />
        <Skeleton className="h-10" />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Rooms</h1>
        <Button testId="add-room" onClick={() => setAddOpen(true)}>
          Add Room
        </Button>
      </div>
      <input
        data-testid="rooms-filter"
        aria-label="Filter rooms by name"
        placeholder="Filter by name…"
        value={nameFilter}
        onChange={(event) => setNameFilter(event.target.value)}
        className="h-9 max-w-xs rounded-md border border-gray-300 px-3 text-sm"
      />
      <Table
        caption="Room management"
        columns={columns}
        rows={rows}
        rowKey={(room) => room.roomId}
        sort={sort}
        onSortChange={(key) =>
          setSort((current) =>
            current?.key === key
              ? { key, direction: current.direction === 'asc' ? 'desc' : 'asc' }
              : { key, direction: 'asc' },
          )
        }
        emptyState={<p className="text-sm text-secondary">No rooms yet. Add your first room.</p>}
      />
      {data ? (
        <Pagination page={data.page} pageSize={data.pageSize} total={data.total} onPageChange={setPage} />
      ) : null}

      {editing ? (
        <InlineEditForm
          room={editing}
          onSaved={(message) => handleSaved(message)}
          onCancelled={() => setEditing(null)}
        />
      ) : null}

      {deactivating ? (
        <DeactivateRoomModal
          room={deactivating}
          onClose={() => setDeactivating(null)}
          onDeactivated={handleDeactivated}
          onBlocked={(bookings) => setBlockingBookings(bookings)}
        />
      ) : null}

      {blockingBookings ? (
        <Modal
          title="Deactivation blocked"
          onClose={() => setBlockingBookings(null)}
          testId="blocking-bookings-modal"
          footer={
            <Button variant="secondary" testId="blocking-bookings-close" onClick={() => setBlockingBookings(null)}>
              Close
            </Button>
          }
        >
          <p className="text-sm text-gray-900">
            The room cannot be deactivated while bookings have not ended:
          </p>
          <ul data-testid="blocking-bookings" className="mt-3 flex flex-col gap-2 text-sm">
            {blockingBookings.map((booking) => (
              <li key={booking.bookingId} className="rounded-md bg-gray-50 p-2">
                {booking.startTime.replace('T', ' ')} – {booking.endTime.replace('T', ' ')} (UTC)
              </li>
            ))}
          </ul>
        </Modal>
      ) : null}

      {addOpen ? (
        <AddRoomModal
          onClose={() => setAddOpen(false)}
          onCreated={() => {
            setAddOpen(false);
            handleSaved('Room created');
          }}
        />
      ) : null}
    </div>
  );
}

function filterAndSort(rooms: Room[], nameFilter: string, sort: { key: string; direction: 'asc' | 'desc' } | null): Room[] {
  const filtered = nameFilter
    ? rooms.filter((room) => room.name.toLowerCase().includes(nameFilter.toLowerCase()))
    : rooms;
  if (!sort) {
    return filtered;
  }
  const direction = sort.direction === 'asc' ? 1 : -1;
  return [...filtered].sort((a, b) => {
    const left = sort.key === 'capacity' ? a.capacity : a.name;
    const right = sort.key === 'capacity' ? b.capacity : b.name;
    if (left < right) return -direction;
    if (left > right) return direction;
    return 0;
  });
}

/** A2 inline edit: row swaps into inputs; Save issues PUT /rooms/{id}. */
function InlineEditForm({
  room,
  onSaved,
  onCancelled,
}: {
  room: Room;
  onSaved: (message: string) => void;
  onCancelled: () => void;
}): JSX.Element {
  const { showToast } = useToast();
  const [name, setName] = useState(room.name);
  const [capacity, setCapacity] = useState(String(room.capacity));
  const [location, setLocation] = useState(room.location);
  const [status, setStatus] = useState<RoomStatus>(room.status);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async (): Promise<void> => {
    setSaving(true);
    setError(null);
    try {
      await updateRoom(room.roomId, {
        name,
        capacity: Number(capacity),
        location,
        status,
      });
      onSaved('Room updated');
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 400) {
        setError(cause.problem.errors?.join('; ') ?? cause.problem.detail ?? 'Invalid room data');
      } else if (cause instanceof ApiError && cause.status === 409) {
        setError('Room name already exists');
      } else {
        showToast({ type: 'error', message: 'Failed to update room' });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-testid={`edit-form-${room.roomId}`} className="rounded-lg border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">Name</span>
          <input
            data-testid={`edit-name-${room.roomId}`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-9 w-48 rounded-md border border-gray-300 px-3"
            aria-label="Room name"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">Capacity</span>
          <input
            data-testid={`edit-capacity-${room.roomId}`}
            type="number"
            min={1}
            value={capacity}
            onChange={(event) => setCapacity(event.target.value)}
            className="h-9 w-24 rounded-md border border-gray-300 px-3"
            aria-label="Room capacity"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">Location</span>
          <input
            data-testid={`edit-location-${room.roomId}`}
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            className="h-9 w-40 rounded-md border border-gray-300 px-3"
            aria-label="Room location"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">Status</span>
          <select
            data-testid={`edit-status-${room.roomId}`}
            value={status}
            onChange={(event) => setStatus(event.target.value as RoomStatus)}
            className="h-9 rounded-md border border-gray-300 px-2"
            aria-label="Room status"
          >
            <option value="active">Active</option>
            <option value="deactivated">Inactive</option>
          </select>
        </label>
        <Button size="sm" testId={`save-room-${room.roomId}`} loading={saving} onClick={handleSave}>
          Save
        </Button>
        <Button variant="secondary" size="sm" testId={`cancel-edit-${room.roomId}`} onClick={onCancelled}>
          Cancel
        </Button>
      </div>
      {error ? (
        <p aria-live="polite" data-testid={`edit-error-${room.roomId}`} className="mt-2 text-xs text-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/** A2 deactivation confirmation; 409 hands the blocking list to the caller. */
function DeactivateRoomModal({
  room,
  onClose,
  onDeactivated,
  onBlocked,
}: {
  room: Room;
  onClose: () => void;
  onDeactivated: () => void;
  onBlocked: (bookings: BookingRef[]) => void;
}): JSX.Element {
  const { showToast } = useToast();
  const [submitting, setSubmitting] = useState(false);

  const handleDeactivate = async (): Promise<void> => {
    setSubmitting(true);
    try {
      await deactivateRoom(room.roomId);
      onDeactivated();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        onBlocked(cause.problem.blockingBookings ?? []);
        onClose();
      } else {
        showToast({ type: 'error', message: 'Failed to deactivate room' });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title="Deactivate room?"
      onClose={onClose}
      testId="deactivate-modal"
      size="sm"
      footer={
        <>
          <Button variant="secondary" testId="deactivate-no" onClick={onClose}>
            Keep Room
          </Button>
          <Button variant="destructive" testId="deactivate-yes" loading={submitting} onClick={handleDeactivate}>
            {submitting ? 'Deactivating…' : 'Deactivate'}
          </Button>
        </>
      }
    >
      <p className="text-sm text-gray-900">
        "{room.name}" will be removed from the catalog (soft delete). Rooms with active bookings
        cannot be deactivated.
      </p>
    </Modal>
  );
}

/** A3 — Add room modal (FR2.4). */
function AddRoomModal({
  onClose,
  onCreated,
}: {
  onClose: () => void;
  onCreated: () => void;
}): JSX.Element {
  const { showToast } = useToast();
  const [name, setName] = useState('');
  const [capacity, setCapacity] = useState('1');
  const [location, setLocation] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const handleCreate = async (): Promise<void> => {
    setCreating(true);
    setError(null);
    try {
      await createRoom({ name, capacity: Number(capacity), location });
      onCreated();
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 400) {
        setError(cause.problem.errors?.join('; ') ?? cause.problem.detail ?? 'Invalid room data');
      } else if (cause instanceof ApiError && cause.status === 409) {
        setError('Room name already exists');
      } else {
        showToast({ type: 'error', message: 'Failed to create room' });
      }
    } finally {
      setCreating(false);
    }
  };

  return (
    <Modal
      title="Add Room"
      onClose={onClose}
      testId="add-room-modal"
      footer={
        <>
          <Button variant="secondary" testId="add-room-cancel" onClick={onClose}>
            Cancel
          </Button>
          <Button testId="add-room-submit" loading={creating} onClick={handleCreate}>
            {creating ? 'Creating…' : 'Create Room'}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">Name</span>
          <input
            data-testid="add-room-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-9 rounded-md border border-gray-300 px-3"
            aria-label="Room name"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">Capacity</span>
          <input
            data-testid="add-room-capacity"
            type="number"
            min={1}
            value={capacity}
            onChange={(event) => setCapacity(event.target.value)}
            className="h-9 rounded-md border border-gray-300 px-3"
            aria-label="Room capacity"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">Location</span>
          <input
            data-testid="add-room-location"
            value={location}
            onChange={(event) => setLocation(event.target.value)}
            className="h-9 rounded-md border border-gray-300 px-3"
            aria-label="Room location"
          />
        </label>
        {error ? (
          <p aria-live="polite" data-testid="add-room-error" className="text-xs text-error">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
