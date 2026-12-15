/**
 * Design System skeleton loader (mockup loading states, NFR1.1): instant
 * feedback while data loads.
 */

export interface SkeletonProps {
  className?: string;
  testId?: string;
}

export function Skeleton({ className = 'h-4 w-full', testId = 'skeleton' }: SkeletonProps): JSX.Element {
  return (
    <div
      data-testid={testId}
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-gray-200 ${className}`}
    />
  );
}
