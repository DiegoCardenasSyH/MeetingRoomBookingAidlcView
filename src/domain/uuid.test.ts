import { describe, expect, it } from 'vitest';
import { createIdempotencyKey } from './uuid';

describe('idempotency key generation (FR4.1, ASM4)', () => {
  it('produces RFC 4122 v4 UUIDs', () => {
    const key = createIdempotencyKey();
    expect(key).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });

  it('generates a fresh key per attempt (no reuse)', () => {
    const keys = new Set(Array.from({ length: 50 }, () => createIdempotencyKey()));
    expect(keys.size).toBe(50);
  });
});
