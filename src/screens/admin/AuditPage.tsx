import { useEffect, useState } from 'react';
import { listAudit } from '../../api/endpoints';
import { loadRoomCatalog } from '../../api/reference';
import { ApiError } from '../../api/client';
import { Button, Pagination, Select, Skeleton, Table, type Column } from '../../components';
import { useToast } from '../../components/Toast';
import type { AuditEntry, AuditListResponse, AuditAction, Room } from '../../domain/types';
import { timeLabel } from '../../domain/calendar';

const PAGE_SIZE = 50;

/**
 * A5 — Audit log (FR8.1-FR8.2): 50/page, timestamp DESC, filters
 * action/user/room/date-range, columns Timestamp/User/Action/Room/Time
 * Range/Correlation ID (ASM6: idempotencyKey for BookingCreated;
 * cancelledBy + reason presence for BookingCancelled). A 403 renders access
 * denied WITHOUT the table.
 */
export function AuditPage(): JSX.Element {
  const { showToast } = useToast();
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [userId, setUserId] = useState('');
  const [roomId, setRoomId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState<AuditListResponse | null>(null);
  const [roomMap, setRoomMap] = useState<Map<string, Room> | null>(null);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setDenied(false);
    Promise.all([
      listAudit({
        action: (action || undefined) as AuditAction | undefined,
        userId: userId || undefined,
        roomId: roomId || undefined,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
      loadRoomCatalog(),
    ])
      .then(([auditData, rooms]) => {
        if (!alive) return;
        setData(auditData);
        setRoomMap(rooms);
        setLoading(false);
      })
      .catch((cause) => {
        if (!alive) return;
        setLoading(false);
        if (cause instanceof ApiError && cause.status === 403) {
          setDenied(true);
          return;
        }
        showToast({ type: 'error', message: 'Failed to load audit log' });
      });
    return () => {
      alive = false;
    };
  }, [page, action, userId, roomId, startDate, endDate, showToast]);

  if (denied) {
    return (
      <div data-testid="audit-denied" className="rounded-lg border border-dashed border-error p-10 text-center">
        <p className="text-sm font-medium text-error">Access denied</p>
        <p className="mt-2 text-sm text-secondary">The audit log is restricted to administrators.</p>
      </div>
    );
  }

  const columns: Array<Column<AuditEntry>> = [
    {
      key: 'timestamp',
      header: 'Timestamp',
      render: (entry) => (
        <span data-testid={`audit-timestamp-${entry.auditId}`}>
          {entry.timestamp.replace('T', ' ').replace('Z', ' UTC')}
        </span>
      ),
    },
    { key: 'user', header: 'User', render: (entry) => entry.userId },
    { key: 'action', header: 'Action', render: (entry) => entry.action },
    { key: 'room', header: 'Room', render: (entry) => roomMap?.get(entry.roomId)?.name ?? entry.roomId },
    { key: 'time', header: 'Time Range', render: (entry) => `${timeLabel(entry.startTime)}–${timeLabel(entry.endTime)}` },
    {
      key: 'correlation',
      header: 'Correlation ID',
      render: (entry) => (
        <span data-testid={`audit-correlation-${entry.auditId}`} className="font-mono text-xs">
          {entry.action === 'BookingCreated'
            ? (entry.idempotencyKey ?? '—')
            : `${entry.cancelledBy ?? '—'}${entry.reason ? ' (with reason)' : ' (no reason)'}`}
        </span>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-xl font-semibold text-gray-900">Audit log</h1>
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setPage(1);
        }}
      >
        <div className="w-44">
          <Select
            label="Action"
            testId="audit-filter-action"
            value={action}
            onChange={setAction}
            options={[
              { value: '', label: 'All actions' },
              { value: 'BookingCreated', label: 'BookingCreated' },
              { value: 'BookingCancelled', label: 'BookingCancelled' },
            ]}
          />
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">User ID</span>
          <input
            data-testid="audit-filter-user"
            value={userId}
            onChange={(event) => setUserId(event.target.value)}
            className="h-9 w-56 rounded-md border border-gray-300 px-3"
          />
        </label>
        <div className="w-44">
          <Select
            label="Room"
            testId="audit-filter-room"
            value={roomId}
            onChange={setRoomId}
            options={[
              { value: '', label: 'All rooms' },
              ...(roomMap ? [...roomMap.values()].map((room) => ({ value: room.roomId, label: room.name })) : []),
            ]}
          />
        </div>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">From</span>
          <input
            data-testid="audit-filter-start"
            type="date"
            value={startDate}
            onChange={(event) => setStartDate(event.target.value)}
            className="h-9 rounded-md border border-gray-300 px-3"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">To</span>
          <input
            data-testid="audit-filter-end"
            type="date"
            value={endDate}
            onChange={(event) => setEndDate(event.target.value)}
            className="h-9 rounded-md border border-gray-300 px-3"
          />
        </label>
        <Button variant="secondary" size="sm" type="submit" testId="audit-apply-filters">
          Apply filters
        </Button>
      </form>
      {loading ? (
        <Skeleton testId="audit-loading" className="h-64" />
      ) : (
        <>
          <Table
            caption="Booking audit log"
            columns={columns}
            rows={data?.entries ?? []}
            rowKey={(entry) => entry.auditId}
            emptyState={<p className="text-sm text-secondary">No audit entries match the filters.</p>}
          />
          {data ? (
            <Pagination
              page={data.pagination.page}
              pageSize={data.pagination.pageSize}
              total={data.pagination.total}
              onPageChange={setPage}
            />
          ) : null}
        </>
      )}
    </div>
  );
}
