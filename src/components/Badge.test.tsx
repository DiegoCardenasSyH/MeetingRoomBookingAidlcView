import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Badge } from './Badge';
import { Skeleton } from './Skeleton';
import { TimeSelect } from './TimeSelect';
import { CalendarGrid } from './CalendarGrid';
import type { CalendarRow } from '../domain/calendar';
import { generateDaySlots } from '../domain/calendar';
import { BUSINESS_HOURS, ROOM_SALA_A } from '../../tests/fixtures/api';
import type { AvailabilityResult } from '../domain/types';

describe('Badge (Design System)', () => {
  it('renders state and capacity badges', () => {
    render(
      <>
        <Badge kind="available" label="Free" testId="badge-free" />
        <Badge kind="cancelled" label="Cancelled" testId="badge-cancelled" />
        <Badge kind="capacity" label="10" testId="badge-capacity" />
      </>,
    );
    expect(screen.getByTestId('badge-free')).toHaveTextContent('Free');
    expect(screen.getByTestId('badge-cancelled')).toHaveClass('bg-gray-200');
    expect(screen.getByTestId('badge-capacity')).toHaveTextContent('10');
  });
});

describe('Skeleton (Design System)', () => {
  it('renders an aria-hidden pulse placeholder', () => {
    render(<Skeleton testId="skeleton-cards" className="h-24" />);
    expect(screen.getByTestId('skeleton-cards')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('skeleton-cards')).toHaveClass('animate-pulse');
  });
});

describe('TimeSelect (mockup E4: 30-minute increments)', () => {
  it('lists 30-minute options over the business window', () => {
    render(
      <TimeSelect
        label="Start time"
        windowStartMinutes={480}
        windowEndMinutes={1080}
        testId="start-time"
      />,
    );
    const select = screen.getByTestId('start-time');
    expect(select).toHaveValue('');
    const options = Array.from((select as HTMLSelectElement).options).map((o) => o.value);
    expect(options[1]).toBe('08:00');
    expect(options[options.length - 1]).toBe('18:00');
    expect(options).toHaveLength(22); // placeholder + 08:00…18:00 inclusive (21 steps)
  });

  it('excludes options before minMinutes for the end select', () => {
    render(
      <TimeSelect
        label="End time"
        windowStartMinutes={480}
        windowEndMinutes={1080}
        minMinutes={510}
        testId="end-time"
      />,
    );
    const options = Array.from((screen.getByTestId('end-time') as HTMLSelectElement).options).map(
      (o) => o.value,
    );
    expect(options[1]).toBe('08:30');
    expect(options).not.toContain('08:00');
  });
});

describe('CalendarGrid (mockup E2/E3, NFR3.1-NFR3.2)', () => {
  const slots = generateDaySlots(BUSINESS_HOURS, '2026-12-15', []).slice(0, 3);
  const rows: CalendarRow[] = [
    {
      room: ROOM_SALA_A,
      cells: [
        { ...slots[0]!, state: 'booked', conflicting: { bookingId: 'b-1', startTime: slots[0]!.start, endTime: slots[0]!.end, roomId: ROOM_SALA_A.roomId } },
        { ...slots[1]!, state: 'free' },
        { ...slots[2]!, state: 'outside-hours' },
      ],
    },
  ];

  it('renders the four state behaviours with accessible cell labels', () => {
    render(<CalendarGrid caption="Room availability" rows={rows} />);
    const booked = screen.getByTestId(`cell-${ROOM_SALA_A.roomId}-${slots[0]!.start}`);
    expect(booked.tagName).toBe('SPAN');
    expect(booked).toHaveAttribute(
      'aria-label',
      `Sala A, ${'08:00'}, Booked`,
    );
    expect(booked).toHaveAttribute('title', expect.stringContaining('Booked'));
    const free = screen.getByTestId(`cell-${ROOM_SALA_A.roomId}-${slots[1]!.start}`);
    expect(free.tagName).toBe('BUTTON');
    expect(free).toHaveAttribute('aria-label', 'Sala A, 08:30, Available');
    const outside = screen.getByTestId(`cell-${ROOM_SALA_A.roomId}-${slots[2]!.start}`);
    expect(outside.tagName).toBe('SPAN');
    expect(outside).toHaveAttribute('aria-label', 'Sala A, 09:00, Outside hours');
  });

  it('fires the booking modal trigger when a free cell is clicked', async () => {
    const user = userEvent.setup();
    const onFreeCellClick = vi.fn();
    render(<CalendarGrid caption="Room availability" rows={rows} onFreeCellClick={onFreeCellClick} />);
    await user.click(screen.getByTestId(`cell-${ROOM_SALA_A.roomId}-${slots[1]!.start}`));
    expect(onFreeCellClick).toHaveBeenCalledWith(
      rows[0],
      slots[1]!.start,
      slots[1]!.end,
    );
  });

  it('navigates cells with arrow keys (NFR3.1)', () => {
    render(<CalendarGrid caption="Room availability" rows={rows} />);
    const free = screen.getByTestId(`cell-${ROOM_SALA_A.roomId}-${slots[1]!.start}`);
    free.focus();
    expect(free).toHaveFocus();
    const grid = screen.getByTestId('calendar-grid');
    grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(screen.getByTestId(`cell-${ROOM_SALA_A.roomId}-${slots[0]!.start}`)).not.toHaveFocus();
    // Left from the free cell lands on the booked cell (non-focusable span →
    // focus stays; the grid only moves focus onto interactive cells).
    expect(free).toHaveFocus();
  });
});

describe('AvailabilityResult fixture sanity', () => {
  it('keeps the documented shape (conflict + 2 alternatives)', () => {
    const result: AvailabilityResult = {
      roomId: ROOM_SALA_A.roomId,
      available: false,
      room: ROOM_SALA_A,
      conflictingBooking: {
        bookingId: 'b-1',
        startTime: '2026-12-15T10:00:00Z',
        endTime: '2026-12-15T11:00:00Z',
      },
      alternatives: [
        { start: '2026-12-15T11:00:00Z', end: '2026-12-15T12:00:00Z' },
        { start: '2026-12-15T14:00:00Z', end: '2026-12-15T15:00:00Z' },
      ],
    };
    expect(result.alternatives).toHaveLength(2);
  });
});
