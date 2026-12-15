import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Pagination, Table, type Column } from './Table';
import { Button } from './Button';

interface Row {
  id: string;
  name: string;
  capacity: number;
}

const COLUMNS: Array<Column<Row>> = [
  {
    key: 'name',
    header: 'Name',
    sortable: true,
    sortValue: (row) => row.name,
    render: (row) => row.name,
  },
  {
    key: 'capacity',
    header: 'Capacity',
    sortable: true,
    sortValue: (row) => row.capacity,
    render: (row) => String(row.capacity),
  },
];

const ROWS: Row[] = [
  { id: '1', name: 'Sala B', capacity: 4 },
  { id: '2', name: 'Sala A', capacity: 10 },
];

describe('Table (Design System, NFR3.2)', () => {
  it('renders the caption and every row, with sortable aria-sort headers', () => {
    render(
      <Table
        caption="Rooms"
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        onSortChange={() => undefined}
      />,
    );
    expect(screen.getByTestId('table')).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(3); // header + 2 rows
    const nameHeader = screen.getByRole('columnheader', { name: /Name/ });
    expect(nameHeader).toHaveAttribute('aria-sort', 'none');
    expect(screen.getByTestId('table-sort-name')).toBeInTheDocument();
  });

  it('renders the empty state with its CTA instead of the table', () => {
    render(
      <Table
        caption="Your Bookings"
        columns={COLUMNS}
        rows={[]}
        rowKey={(row) => row.id}
        emptyState={
          <>
            <p>No bookings yet. Book your first room!</p>
            <Button testId="empty-cta">Browse rooms</Button>
          </>
        }
      />,
    );
    expect(screen.queryByTestId('table')).not.toBeInTheDocument();
    expect(screen.getByTestId('table-empty')).toHaveTextContent(
      'No bookings yet. Book your first room!',
    );
  });
});

describe('Table sorting (controlled, FR5.5/ASM5 client-side ordering)', () => {
  it('sorts over the loaded page using sortValue and announces direction', async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    // The parent screen owns the ordering (client-side over the loaded page);
    // the table renders the rows it receives and announces the sort state.
    const { rerender } = render(
      <Table
        caption="Rooms"
        columns={COLUMNS}
        rows={[ROWS[1]!, ROWS[0]!]}
        rowKey={(row) => row.id}
        sort={{ key: 'name', direction: 'asc' }}
        onSortChange={onSortChange}
      />,
    );
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Sala A');
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute(
      'aria-sort',
      'ascending',
    );
    await user.click(screen.getByTestId('table-sort-name'));
    expect(onSortChange).toHaveBeenCalledWith('name');
    rerender(
      <Table
        caption="Rooms"
        columns={COLUMNS}
        rows={ROWS}
        rowKey={(row) => row.id}
        sort={{ key: 'name', direction: 'desc' }}
        onSortChange={onSortChange}
      />,
    );
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Sala B');
    expect(screen.getByRole('columnheader', { name: /Name/ })).toHaveAttribute(
      'aria-sort',
      'descending',
    );
  });
});

describe('Pagination (Design System)', () => {
  it('navigates between pages and disables the ends', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();
    const { rerender } = render(
      <Pagination page={2} pageSize={20} total={45} onPageChange={onPageChange} />,
    );
    expect(screen.getByTestId('pagination-status')).toHaveTextContent('Page 2 of 3');
    await user.click(screen.getByTestId('pagination-prev'));
    expect(onPageChange).toHaveBeenCalledWith(1);
    rerender(<Pagination page={1} pageSize={20} total={45} onPageChange={onPageChange} />);
    expect(screen.getByTestId('pagination-prev')).toBeDisabled();
    await user.click(screen.getByTestId('pagination-next'));
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});
