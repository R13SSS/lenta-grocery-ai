import { describe, expect, it } from 'vitest';
import { ownerPasswordVerifier, randomToken, sha256Hex, timingSafeEqualStr, tokenHash } from '../src/index.js';

describe('infra-crypto', () => {
  it('sha256Hex matches known vector', async () => {
    expect(await sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('randomToken is base64url, 43 chars, unique', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const t = randomToken();
      expect(t).toMatch(/^[A-Za-z0-9_-]{43}$/);
      seen.add(t);
    }
    expect(seen.size).toBe(200);
    expect(() => randomToken(8)).toThrow();
  });

  it('timingSafeEqualStr', () => {
    expect(timingSafeEqualStr('abc', 'abc')).toBe(true);
    expect(timingSafeEqualStr('abc', 'abd')).toBe(false);
    expect(timingSafeEqualStr('abc', 'abcd')).toBe(false);
    expect(timingSafeEqualStr('', '')).toBe(true);
  });

  it('verifiers are domain-separated', async () => {
    const p = 'correct horse battery staple';
    expect(await ownerPasswordVerifier(p)).not.toBe(await sha256Hex(p));
    expect(await tokenHash(p)).not.toBe(await ownerPasswordVerifier(p));
    expect(await ownerPasswordVerifier(p)).toMatch(/^[0-9a-f]{64}$/);
  });
});
