/**
 * @lga/infra-crypto — small WebCrypto helpers shared by the Worker and tooling.
 *
 * Scope after ADR-021: Lenta credentials are never stored in the cloud, so the envelope/vault design
 * from ARCHITECTURE_PROPOSAL §8.1 is not needed yet. What the platform needs now:
 * - high-entropy bearer tokens (sessions, ingest, widget) — stored only as SHA-256 hashes;
 * - constant-time comparison;
 * - the owner-password verifier (ADR-022).
 */

const encoder = new TextEncoder();

/** Random token, 32 bytes → 43 chars base64url (no padding). */
export function randomToken(bytes = 32): string {
  if (!Number.isInteger(bytes) || bytes < 16 || bytes > 64) throw new Error('token size must be 16..64 bytes');
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  return base64url(buf);
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return hex(new Uint8Array(digest));
}

/** Constant-time string comparison (length is not secret here: hashes have fixed length). */
export function timingSafeEqualStr(a: string, b: string): boolean {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Domain-separated verifier for the owner password (ADR-022). Computed in CI, compared in the Worker. */
export const OWNER_PASSWORD_DOMAIN = 'lga-owner-password-v1:';

export function ownerPasswordVerifier(password: string): Promise<string> {
  return sha256Hex(OWNER_PASSWORD_DOMAIN + password);
}

/** Hash used to store bearer tokens (sessions, ingest, widget) at rest. */
export const TOKEN_DOMAIN = 'lga-token-v1:';

export function tokenHash(token: string): Promise<string> {
  return sha256Hex(TOKEN_DOMAIN + token);
}

function hex(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += b.toString(16).padStart(2, '0');
  return s;
}

function base64url(bytes: Uint8Array): string {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
