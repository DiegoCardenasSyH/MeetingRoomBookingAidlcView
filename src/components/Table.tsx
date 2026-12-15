import type { ReactNode } from 'react';

/**
 * Design System table (mockup "Tables"): sticky header, sortable columns
 * with aria-sort, pagination controls, empty state with CTA. Encapsulates
 * the a11y contract shared by E5, A2, A4, A5 and A8 (caption, scope="col").
 */

export interface Column<Row> {
  key: string;
  header: string;
  /** Enables the sort button on this column. */
  sortable?: boolean;
  /** Value used when sorting this column (defaults to the raw render key). */
  sortValue?: (row: Row) => string | number;
  render: (row: Row) => ReactNode;
}

export interface TableProps<Row> {
  caption: string;
  columns: Array<Column<Row>>;
  rows: readonly Row[];
  rowKey: (row: Row) => string;
  sort?: { key: string; direction: 'asc' | 'desc' } | null;
  onSortChange?: (key: string) => void;
  emptyState?: ReactNode;
  testId?: string;
}

export function Table<Row>({
  caption,
  columns,
  rows,
  rowKey,
  sort = null,
  onSortChange,
  emptyState,
  testId = 'table',
}: TableProps<Row>): JSX.Element {
  if (rows.length === 0 && emptyState) {
    return (
      <div data-testid={`${testId}-empty`} className="flex flex-col items-center gap-3 py-16 text-center">
        {emptyState}
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
      <div className="max-h-[70vh] overflow-auto">
        <table data-testid={testId} className="w-full border-collapse text-left text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 z-10 bg-gray-50">
            <tr>
              {columns.map((column) => {
                const isSorted = sort?.key === column.key;
                const ariaSort = isSorted
                  ? sort!.direction === 'asc'
                    ? 'ascending'
                    : 'descending'
                  : column.sortable
                    ? 'none'
                    : undefined;
                return (
                  <th
                    key={column.key}
                    scope="col"
                    aria-sort={ariaSort}
                    className="border-b border-gray-200 px-4 py-3 font-semibold text-secondary"
                  >
                    {column.sortable && onSortChange ? (
                      <button
                        type="button"
                        data-testid={`${testId}-sort-${column.key}`}
                        onClick={() => onSortChange(column.key)}
                        className="inline-flex items-center gap-1 hover:text-primary"
                      >
                        {column.header}
                        <span aria-hidden="true">{isSorted ? (sort!.direction === 'asc' ? '▲' : '▼') : '↕'}</span>
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={rowKey(row)} className="border-b border-gray-100 hover:bg-gray-50">
                {columns.map((column) => (
                  <td key={column.key} className="px-4 py-3 align-middle">
                    {column.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Pagination controls (aria-label="Pagination" per mockup). */
export interface PaginationProps {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
}

export function Pagination({
  page,
  pageSize,
  total,
  onPageChange,
}: PaginationProps): JSX.Element {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  return (
    <nav aria-label="Pagination" data-testid="pagination" className="flex items-center justify-end gap-3 py-3 text-sm">
      <button
        type="button"
        data-testid="pagination-prev"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
        className="rounded-md border border-gray-300 px-3 py-1.5 disabled:opacity-50"
      >
        Previous
      </button>
      <span data-testid="pagination-status">
        Page {page} of {pageCount}
      </span>
      <button
        type="button"
        data-testid="pagination-next"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
        className="rounded-md border border-gray-300 px-3 py-1.5 disabled:opacity-50"
      >
        Next
      </button>
    </nav>
  );
}
