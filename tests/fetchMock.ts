import { vi } from 'vitest';

/**
 * Global fetch mock helper (unit-test instructions): installs a fetch stub
 * with `vi.stubGlobal` and records every call for assertions. Never hits the
 * real backend.
 */

export interface RecordedRequest {
  url: string;
  method: string;
  headers: Headers | undefined;
  body: string | undefined;
}

export type FetchHandler = (
  url: string,
  init: RequestInit | undefined,
) => Response | Promise<Response>;

export function jsonResponse(status: number, body: unknown, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

export function problemResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/problem+json' },
  });
}

export function installFetchMock(handler: FetchHandler): { calls: RecordedRequest[] } {
  const calls: RecordedRequest[] = [];
  const mock = vi.fn(async (url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    calls.push({
      url: String(url),
      method: (init?.method ?? 'GET').toUpperCase(),
      headers: init?.headers instanceof Headers ? init.headers : undefined,
      body: typeof init?.body === 'string' ? init.body : undefined,
    });
    return handler(String(url), init);
  });
  vi.stubGlobal('fetch', mock);
  return { calls };
}
