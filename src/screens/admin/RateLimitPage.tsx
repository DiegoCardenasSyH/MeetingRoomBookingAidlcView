import { useEffect, useState } from 'react';
import { getRateLimit } from '../../api/endpoints';
import { Skeleton } from '../../components';
import { useToast } from '../../components/Toast';
import type { RateLimitConfig } from '../../domain/types';

/**
 * A7 — Rate limit (FR7.3, read-only per the approved mockup): displays the
 * current limits from GET /config/rate-limit. Writing from the UI is out of
 * scope (documented decision), even though the API exposes route 20.
 */
export function RateLimitPage(): JSX.Element {
  const { showToast } = useToast();
  const [config, setConfig] = useState<RateLimitConfig | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let alive = true;
    getRateLimit()
      .then((value) => {
        if (!alive) return;
        setConfig(value);
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setLoading(false);
        showToast({ type: 'error', message: 'Failed to load rate limit' });
      });
    return () => {
      alive = false;
    };
  }, [showToast]);

  if (loading) {
    return <Skeleton testId="rate-limit-loading" className="h-40" />;
  }

  return (
    <div className="max-w-md">
      <h1 className="mb-4 text-xl font-semibold text-gray-900">Rate limit</h1>
      <div data-testid="rate-limit-card" className="rounded-lg bg-white p-6 shadow-sm">
        <p data-testid="rate-limit-requests" className="text-2xl font-semibold text-gray-900">
          {config?.requestsPerMinute ?? '—'} requests/minute per user
        </p>
        <p data-testid="rate-limit-window" className="mt-2 text-sm text-secondary">
          Sliding window of {config?.windowSeconds ?? '—'} seconds. Limits apply to the booking,
          availability and config routes.
        </p>
        <p className="mt-4 text-xs text-gray-500">
          View only: limits are configured through the deployment, not from the UI.
        </p>
      </div>
    </div>
  );
}
