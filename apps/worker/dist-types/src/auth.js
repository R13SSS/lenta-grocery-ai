import { ownerPasswordVerifier, randomToken, timingSafeEqualStr, tokenHash } from '@lga/infra-crypto';
export const SESSION_COOKIE = 'lga_session';
export const SESSION_TTL_SECONDS = 30 * 24 * 3600;
export const LOGIN_WINDOW_MINUTES = 15;
export const LOGIN_MAX_FAILURES = 5;
const LAST_SEEN_UPDATE_MS = 3600_000;
export function nowIso(nowMs = Date.now()) {
    return new Date(nowMs).toISOString();
}
function windowStart(nowMs) {
    const size = LOGIN_WINDOW_MINUTES * 60_000;
    const start = Math.floor(nowMs / size) * size;
    return { key: nowIso(start), endsMs: start + size };
}
export async function login(env, password, userAgent, nowMs = Date.now()) {
    const expected = env.OWNER_PASSWORD_SHA256?.trim().toLowerCase();
    if (!expected || !/^[0-9a-f]{64}$/.test(expected))
        return { kind: 'not_configured' };
    const w = windowStart(nowMs);
    const row = await env.DB.prepare('SELECT failures FROM auth_failures WHERE window_start = ?1')
        .bind(w.key)
        .first();
    if ((row?.failures ?? 0) >= LOGIN_MAX_FAILURES) {
        return { kind: 'throttled', retryAfterSeconds: Math.max(1, Math.ceil((w.endsMs - nowMs) / 1000)) };
    }
    const actual = await ownerPasswordVerifier(password);
    if (!timingSafeEqualStr(actual, expected)) {
        await env.DB.batch([
            env.DB.prepare('INSERT INTO auth_failures (window_start, failures) VALUES (?1, 1) ' +
                'ON CONFLICT(window_start) DO UPDATE SET failures = failures + 1').bind(w.key),
            env.DB.prepare('DELETE FROM auth_failures WHERE window_start < ?1').bind(nowIso(nowMs - 24 * 3600_000)),
        ]);
        return { kind: 'invalid' };
    }
    const token = randomToken();
    const hash = await tokenHash(token);
    const created = nowIso(nowMs);
    const expiresAt = nowIso(nowMs + SESSION_TTL_SECONDS * 1000);
    await env.DB.batch([
        env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen_at, user_agent) VALUES (?1, 1, ?2, ?3, ?2, ?4)').bind(hash, created, expiresAt, userAgent ? userAgent.slice(0, 200) : null),
        env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?1').bind(created),
    ]);
    return { kind: 'ok', token, expiresAt };
}
export async function readSession(env, token, nowMs = Date.now()) {
    if (!token || !/^[A-Za-z0-9_-]{43}$/.test(token))
        return null;
    const hash = await tokenHash(token);
    const row = await env.DB.prepare('SELECT user_id, expires_at, last_seen_at FROM sessions WHERE token_hash = ?1 AND expires_at > ?2')
        .bind(hash, nowIso(nowMs))
        .first();
    if (!row)
        return null;
    // Internal timestamps are canonical ISO-8601 UTC strings → lexicographic order = time order.
    if (row.last_seen_at < nowIso(nowMs - LAST_SEEN_UPDATE_MS)) {
        await env.DB.prepare('UPDATE sessions SET last_seen_at = ?2 WHERE token_hash = ?1').bind(hash, nowIso(nowMs)).run();
    }
    return { userId: row.user_id, expiresAt: row.expires_at, tokenHash: hash };
}
export async function logout(env, token) {
    if (!token)
        return;
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?1').bind(await tokenHash(token)).run();
}
export function sessionCookie(token, maxAgeSeconds) {
    return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAgeSeconds}`;
}
export function clearedSessionCookie() {
    return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`;
}
//# sourceMappingURL=auth.js.map