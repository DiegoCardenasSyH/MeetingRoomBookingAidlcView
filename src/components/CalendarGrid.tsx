import { useRef } from 'react';
import type { CalendarRow, CellState } from '../domain/calendar';
import { timeLabel } from '../domain/calendar';

/**
 * Design System calendar grid (mockup E2/E3): one row per room, 30-minute
 * columns, the four approved cell states, hover tooltip on booked cells,
 * click on free cells, full keyboard navigation with arrow keys
 * (NFR3.1) and per-cell aria-label ("Room A, 10:00, Available").
 */

import { Badge } from './Badge';

export interface CalendarGridProps {
  /** Screen-reader caption of the grid table. */
  caption: string;
  rows: readonly CalendarRow[];
  onFreeCellClick?: (row: CalendarRow, cellStart: string, cellEnd: string) => void;
  testId?: string;
}

const STATE_LABELS: Record<CellState, string> = {
  free: 'Available',
  booked: 'Booked',
  current: 'Available (current slot)',
  'outside-hours': 'Outside hours',
};

const STATE_STYLES: Record<CellState, string> = {
  free: 'bg-green-50 hover:bg-green-100',
  booked: 'bg-red-100',
  current: 'bg-green-50 ring-2 ring-inset ring-info',
  'outside-hours': 'bg-gray-100',
};

export function CalendarGrid({
  caption,
  rows,
  onFreeCellClick,
  testId = 'calendar-grid',
}: CalendarGridProps): JSX.Element {
  const gridRef = useRef<HTMLTableElement>(null);

  const moveFocus = (fromCell: HTMLElement, deltaRow: number, deltaCol: number): void => {
    const cell = fromCell.closest('td');
    const row = cell?.parentElement;
    if (!cell || !row || !gridRef.current) {
      return;
    }
    const tbody = gridRef.current.querySelector('tbody');
    const allRows: HTMLTableRowElement[] = tbody ? Array.from(tbody.rows) : [];
    const rowIndex = allRows.indexOf(row as HTMLTableRowElement);
    const colIndex = Array.from((row as HTMLTableRowElement).cells).indexOf(cell as HTMLTableCellElement);
    const targetRow = allRows[rowIndex + deltaRow];
    const targetCell = targetRow?.cells[colIndex + deltaCol];
    const button = targetCell?.querySelector<HTMLElement>('button, [tabindex]:not([tabindex="-1"])');
    button?.focus();
  };

  return (
    <div className="overflow-auto rounded-lg border border-gray-200 bg-white shadow-sm">
      <table ref={gridRef} data-testid={testId} className="w-full border-collapse text-sm">
        <caption className="sr-only">{caption}</caption>
        <thead className="sticky top-0 bg-gray-50">
          <tr>
            <th scope="col" className="border-b border-gray-200 px-3 py-2 text-left font-semibold text-secondary">
              Room
            </th>
            {rows[0]?.cells.map((cell) => (
              <th
                key={cell.start}
                scope="col"
                className="border-b border-gray-200 px-1 py-2 text-center text-xs font-medium text-secondary"
              >
                {timeLabel(cell.start)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody
          onKeyDown={(event) => {
            const target = event.target as HTMLElement;
            if (target.tagName !== 'BUTTON' && target.getAttribute('tabindex') === null) {
              return;
            }
            switch (event.key) {
              case 'ArrowRight':
                event.preventDefault();
                moveFocus(target, 0, 1);
                break;
              case 'ArrowLeft':
                event.preventDefault();
                moveFocus(target, 0, -1);
                break;
              case 'ArrowDown':
                event.preventDefault();
                moveFocus(target, 1, 0);
                break;
              case 'ArrowUp':
                event.preventDefault();
                moveFocus(target, -1, 0);
                break;
              default:
                break;
            }
          }}
        >
          {rows.map((row) => (
            <tr key={row.room.roomId} className="border-b border-gray-100">
              <th scope="row" className="whitespace-nowrap px-3 py-2 text-left align-middle">
                <div className="font-medium text-gray-900">{row.room.name}</div>
                <div className="flex items-center gap-1 text-xs text-secondary">
                  <Badge kind="capacity" label={`${row.room.capacity}`} testId={`room-capacity-${row.room.roomId}`} />
                  <span>{row.room.location}</span>
                </div>
              </th>
              {row.cells.map((cell) => {
                const label = `${row.room.name}, ${timeLabel(cell.start)}, ${STATE_LABELS[cell.state]}`;
                const testid = `cell-${row.room.roomId}-${cell.start}`;
                if (cell.state === 'free' || cell.state === 'current') {
                  return (
                    <td key={cell.start} className="p-0.5 align-middle">
                      <button
                        type="button"
                        data-testid={testid}
                        aria-label={label}
                        title={label}
                        onClick={() => onFreeCellClick?.(row, cell.start, cell.end)}
                        className={`block h-14 w-full rounded-sm text-xs ${STATE_STYLES[cell.state]}`}
                      >
                        <span aria-hidden="true">{cell.state === 'current' ? '●' : ''}</span>
                      </button>
                    </td>
                  );
                }
                return (
                  <td key={cell.start} className="p-0.5 align-middle">
                    <span
                      data-testid={testid}
                      aria-label={label}
                      title={
                        cell.state === 'booked'
                          ? `Booked ${timeLabel(cell.conflicting?.startTime ?? cell.start)}–${timeLabel(cell.conflicting?.endTime ?? cell.end)}`
                          : undefined
                      }
                      className={`block h-14 w-full rounded-sm text-xs ${STATE_STYLES[cell.state]} ${
                        cell.state === 'outside-hours' ? 'cursor-not-allowed opacity-60' : 'cursor-not-allowed'
                      }`}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
