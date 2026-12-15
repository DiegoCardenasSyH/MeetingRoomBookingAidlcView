/**
 * Idempotency-Key generation (FR4.1, ASM4): one UUID per booking attempt,
 * conserved only for retrying that same attempt.
 *
 * Uses the platform `crypto.randomUUID` when present and falls back to a
 * RFC 4122 v4 implementation over `crypto.getRandomValues` (jsdom and older
 * browsers may lack randomUUID).
 */

const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

function randomHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function fallbackUuidV4(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  const hex = randomHex(bytes);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    // Version 4 nibble.
    `4${hex.slice(13, 16)}`,
    // Variant bits (10xx).
    `${((parseInt(hex.slice(16, 17), 16) & 0x3) | 0x8).toString(16)}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}

/** Returns a fresh RFC 4122 v4 UUID for a new booking attempt. */
export function createIdempotencyKey(): string {
  const uuid =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : fallbackUuidV4();
  if (!UUID_V4_PATTERN.test(uuid)) {
    throw new Error(`Generated idempotency key is not a valid UUID v4: ${uuid}`);
  }
  return uuid;
}
