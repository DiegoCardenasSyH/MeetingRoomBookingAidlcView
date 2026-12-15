import { useEffect, useState } from 'react';
import { createHoliday, deleteHoliday, listHolidays, renameHoliday } from '../../api/endpoints';
import { invalidateReferenceData } from '../../api/reference';
import { ApiError } from '../../api/client';
import { Button, Modal, Pagination, Skeleton, Table, type Column } from '../../components';
import { useToast } from '../../components/Toast';
import type { Holiday } from '../../domain/types';

const PAGE_SIZE = 20;

/**
 * A8 — Holidays (FR7.2, decision Q5): the approved table + modal patterns
 * applied to the holiday calendar (routes 15-18): create, rename and delete
 * with 404/400 feedback.
 */
export function HolidaysPage(): JSX.Element {
  const { showToast } = useToast();
  const [holidays, setHolidays] = useState<Holiday[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [addOpen, setAddOpen] = useState(false);
  const [renaming, setRenaming] = useState<Holiday | null>(null);
  const [deleting, setDeleting] = useState<Holiday | null>(null);

  const refresh = (): void => {
    listHolidaysSafe().then((list) => {
      if (list) {
        setHolidays(list);
      }
    });
  };

  const listHolidaysSafe = async (): Promise<Holiday[] | null> => {
    try {
      const response = await listHolidays();
      return response.holidays;
    } catch {
      showToast({ type: 'error', message: 'Failed to load holidays' });
      return null;
    }
  };

  useEffect(() => {
    let alive = true;
    setLoading(true);
    listHolidaysSafe()
      .then((list) => {
        if (!alive) return;
        if (list) {
          setHolidays(list);
        }
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setLoading(false);
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const columns: Array<Column<Holiday>> = [
    { key: 'date', header: 'Date', render: (holiday) => holiday.date },
    { key: 'name', header: 'Name', render: (holiday) => holiday.name },
    {
      key: 'actions',
      header: 'Actions',
      render: (holiday) => (
        <div className="flex gap-2">
          <Button
            variant="ghost"
            size="sm"
            testId={`rename-holiday-${holiday.date}`}
            onClick={() => setRenaming(holiday)}
          >
            Rename
          </Button>
          <Button
            variant="ghost"
            size="sm"
            testId={`delete-holiday-${holiday.date}`}
            onClick={() => setDeleting(holiday)}
          >
            Delete
          </Button>
        </div>
      ),
    },
  ];

  const pageRows = holidays.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  if (loading) {
    return <Skeleton testId="holidays-loading" className="h-64" />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-gray-900">Holidays</h1>
        <Button testId="add-holiday" onClick={() => setAddOpen(true)}>
          Add Holiday
        </Button>
      </div>
      <Table
        caption="Holiday calendar"
        columns={columns}
        rows={pageRows}
        rowKey={(holiday) => holiday.date}
        emptyState={<p className="text-sm text-secondary">No holidays configured.</p>}
      />
      <Pagination page={page} pageSize={PAGE_SIZE} total={holidays.length} onPageChange={setPage} />

      {addOpen ? (
        <HolidayFormModal
          title="Add Holiday"
          initialDate=""
          initialName=""
          submitLabel="Create Holiday"
          onSubmit={async (date, name) => {
            try {
              await createHoliday({ date, name });
              showToast({ type: 'success', message: 'Holiday created' });
              invalidateReferenceData();
              refresh();
              return null;
            } catch (cause) {
              return holidayError(cause);
            }
          }}
          onClose={() => setAddOpen(false)}
        />
      ) : null}

      {renaming ? (
        <HolidayFormModal
          title="Rename Holiday"
          initialDate={renaming.date}
          initialName={renaming.name}
          submitLabel="Save"
          dateReadOnly
          onSubmit={async (_date, name) => {
            try {
              await renameHoliday(renaming.date, name);
              showToast({ type: 'success', message: 'Holiday renamed' });
              invalidateReferenceData();
              refresh();
              return null;
            } catch (cause) {
              return holidayError(cause);
            }
          }}
          onClose={() => setRenaming(null)}
        />
      ) : null}

      {deleting ? (
        <Modal
          title="Delete holiday?"
          onClose={() => setDeleting(null)}
          testId="delete-holiday-modal"
          size="sm"
          footer={
            <>
              <Button variant="secondary" testId="delete-holiday-no" onClick={() => setDeleting(null)}>
                Keep Holiday
              </Button>
              <Button
                variant="destructive"
                testId="delete-holiday-yes"
                onClick={async () => {
                  try {
                    await deleteHoliday(deleting.date);
                    showToast({ type: 'success', message: 'Holiday deleted' });
                    invalidateReferenceData();
                    refresh();
                    setDeleting(null);
                  } catch (cause) {
                    const message = holidayError(cause);
                    if (message) {
                      showToast({ type: 'error', message });
                    }
                    setDeleting(null);
                  }
                }}
              >
                Delete
              </Button>
            </>
          }
        >
          <p className="text-sm text-gray-900">
            "{deleting.name}" ({deleting.date}) will no longer block bookings.
          </p>
        </Modal>
      ) : null}
    </div>
  );
}

function holidayError(cause: unknown): string | null {
  if (cause instanceof ApiError) {
    if (cause.status === 404) {
      return 'Holiday not found for that date';
    }
    if (cause.status === 400) {
      return cause.problem.errors?.join('; ') ?? cause.problem.detail ?? 'Invalid holiday';
    }
    return cause.problem.detail ?? 'Operation failed';
  }
  return 'Operation failed';
}

/** Shared create/rename modal for A8 (approved table+modal pattern). */
function HolidayFormModal({
  title,
  initialDate,
  initialName,
  submitLabel,
  dateReadOnly = false,
  onSubmit,
  onClose,
}: {
  title: string;
  initialDate: string;
  initialName: string;
  submitLabel: string;
  dateReadOnly?: boolean;
  onSubmit: (date: string, name: string) => Promise<string | null>;
  onClose: () => void;
}): JSX.Element {
  const [date, setDate] = useState(initialDate);
  const [name, setName] = useState(initialName);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (): Promise<void> => {
    if (!date || !name.trim()) {
      setError('Date and name are required');
      return;
    }
    setSaving(true);
    setError(null);
    const failure = await onSubmit(date, name.trim());
    setSaving(false);
    if (failure) {
      setError(failure);
    } else {
      onClose();
    }
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      testId="holiday-form-modal"
      size="sm"
      footer={
        <>
          <Button variant="secondary" testId="holiday-form-cancel" onClick={onClose}>
            Cancel
          </Button>
          <Button testId="holiday-form-submit" loading={saving} onClick={handleSubmit}>
            {saving ? 'Saving…' : submitLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">Date</span>
          <input
            data-testid="holiday-date"
            type="date"
            value={date}
            disabled={dateReadOnly}
            onChange={(event) => setDate(event.target.value)}
            className="h-9 rounded-md border border-gray-300 px-3"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          <span className="font-medium text-secondary">Name</span>
          <input
            data-testid="holiday-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="h-9 rounded-md border border-gray-300 px-3"
          />
        </label>
        {error ? (
          <p aria-live="polite" data-testid="holiday-error" className="text-xs text-error">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
