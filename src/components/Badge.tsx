/**
 * Design System badges (mockup "Badges"): calendar/booking states and the
 * capacity badge.
 */

export type BadgeKind =
  | 'available'
  | 'booked'
  | 'cancelled'
  | 'outside-hours'
  | 'capacity'
  | 'upcoming'
  | 'past';

const BADGE_STYLES: Record<BadgeKind, string> = {
  available: 'bg-green-100 text-green-800',
  booked: 'bg-red-100 text-red-800',
  cancelled: 'bg-gray-200 text-gray-600',
  'outside-hours': 'bg-gray-100 text-gray-500',
  capacity: 'bg-blue-100 text-blue-800',
  upcoming: 'bg-green-100 text-green-800',
  past: 'bg-gray-200 text-gray-600',
};

export interface BadgeProps {
  kind: BadgeKind;
  label: string;
  testId?: string;
}

export function Badge({ kind, label, testId = 'badge' }: BadgeProps): JSX.Element {
  return (
    <span
      data-testid={testId}
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${BADGE_STYLES[kind]}`}
    >
      {label}
    </span>
  );
}
