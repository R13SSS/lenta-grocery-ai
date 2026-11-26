import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
const BASE = 'https://lga.example';
const PASSWORD = 'test-owner-password-0123456789';
function req(path, init = {}) {
    return exports.default.fetch(new Request(BASE + path, init));
}
function postJson(path, body, headers = {}) {
    return req(path, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: BASE, ...headers },
        body: JSON.stringify(body),
    });
}
function cookieFrom(res) {
    const set = res.headers.get('Set-Cookie') ?? '';
    return set.split(';')[0] ?? '';
}
beforeEach(async () => {
    await env.DB.batch([env.DB.prepare('DELETE FROM sessions'), env.DB.prepare('DELETE FROM auth_failures')]);
});
describe('health', () => {
    it('reports db and schema version', async () => {
        const res = await req('/api/v1/health');
        expect(res.status).toBe(200);
        const body = (await res.json());
        expect(body).toMatchObject({ ok: true, db: 'ok', schemaVersion: '1', version: 'test', authConfigured: true });
        expect(res.headers.get('Cache-Control')).toBe('no-store');
        expect(res.headers.get('Content-Security-Policy')).toContain("default-src 'self'");
    });
});
describe('owner authentication (ADR-022)', () => {
    it('login → me → logout', async () => {
        const login = await postJson('/api/v1/auth/login', { password: PASSWORD });
        expect(login.status).toBe(200);
        const setCookie = login.headers.get('Set-Cookie') ?? '';
        expect(setCookie).toMatch(/^lga_session=[A-Za-z0-9_-]{43};/);
        expect(setCookie).toContain('HttpOnly');
        expect(setCookie).toContain('Secure');
        expect(setCookie).toContain('SameSite=Strict');
        const cookie = cookieFrom(login);
        const me = await req('/api/v1/me', { headers: { Cookie: cookie } });
        expect(me.status).toBe(200);
        expect(await me.json()).toMatchObject({ user: { id: 1, timezone: 'Europe/Moscow', currency: 'RUB' } });
        // Only the hash of the token is stored.
        const stored = await env.DB.prepare('SELECT token_hash FROM sessions').all();
        expect(stored.results).toHaveLength(1);
        expect(stored.results[0]?.token_hash).toMatch(/^[0-9a-f]{64}$/);
        expect(cookie).not.toContain(stored.results[0]?.token_hash ?? 'x');
        const out = await postJson('/api/v1/auth/logout', {}, { Cookie: cookie });
        expect(out.status).toBe(200);
        expect((await req('/api/v1/me', { headers: { Cookie: cookie } })).status).toBe(401);
    });
    it('rejects wrong password and throttles after 5 failures', async () => {
        for (let i = 0; i < 5; i++) {
            expect((await postJson('/api/v1/auth/login', { password: `wrong-${i}` })).status).toBe(401);
        }
        const blocked = await postJson('/api/v1/auth/login', { password: PASSWORD });
        expect(blocked.status).toBe(429);
        expect(Number(blocked.headers.get('Retry-After'))).toBeGreaterThan(0);
    });
    it('requires same-origin JSON for mutations', async () => {
        const noOrigin = await req('/api/v1/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ password: PASSWORD }),
        });
        expect(noOrigin.status).toBe(403);
        const foreign = await postJson('/api/v1/auth/login', { password: PASSWORD }, { Origin: 'https://evil.example' });
        expect(foreign.status).toBe(403);
        const form = await req('/api/v1/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded', Origin: BASE },
            body: 'password=x',
        });
        expect(form.status).toBe(415);
    });
    it('rejects malformed and forged session cookies', async () => {
        expect((await req('/api/v1/me')).status).toBe(401);
        expect((await req('/api/v1/me', { headers: { Cookie: 'lga_session=abc' } })).status).toBe(401);
        const forged = 'lga_session=' + 'A'.repeat(43);
        expect((await req('/api/v1/me', { headers: { Cookie: forged } })).status).toBe(401);
    });
    it('expired sessions are rejected', async () => {
        const login = await postJson('/api/v1/auth/login', { password: PASSWORD });
        const cookie = cookieFrom(login);
        await env.DB.prepare("UPDATE sessions SET expires_at = '2000-01-01T00:00:00.000Z'").run();
        expect((await req('/api/v1/me', { headers: { Cookie: cookie } })).status).toBe(401);
    });
    it('validates the login body', async () => {
        expect((await postJson('/api/v1/auth/login', { password: '' })).status).toBe(400);
        expect((await postJson('/api/v1/auth/login', { password: 'x'.repeat(257) })).status).toBe(400);
        expect((await postJson('/api/v1/auth/login', { nope: 1 })).status).toBe(400);
    });
    it('unknown API routes are 404 JSON', async () => {
        const res = await req('/api/v1/nope');
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ error: 'not_found' });
    });
});
describe('D1 schema rules (STRICT, integer money)', () => {
    it('STRICT tables reject wrong types', async () => {
        await expect(env.DB.prepare("INSERT INTO auth_failures (window_start, failures) VALUES ('w', 'many')").run()).rejects.toThrow();
        await expect(env.DB.prepare("INSERT INTO auth_failures (window_start, failures) VALUES ('w', 1.5)").run()).rejects.toThrow();
    });
    it('SUM over INTEGER kopeck columns is exact and overflow raises', async () => {
        await env.DB.exec('CREATE TABLE IF NOT EXISTS t_money (k INTEGER NOT NULL) STRICT');
        await env.DB.exec('DELETE FROM t_money');
        await env.DB.batch([
            env.DB.prepare('INSERT INTO t_money (k) VALUES (?1)').bind(59999),
            env.DB.prepare('INSERT INTO t_money (k) VALUES (?1)').bind(17520),
            env.DB.prepare('INSERT INTO t_money (k) VALUES (?1)').bind(-1),
        ]);
        const row = await env.DB.prepare('SELECT SUM(k) AS s FROM t_money').first();
        expect(row?.s).toBe(77518);
        await env.DB.exec('INSERT INTO t_money (k) VALUES (9223372036854775807)');
        await expect(env.DB.prepare('SELECT SUM(k) AS s FROM t_money').first()).rejects.toThrow();
    });
    it('owner row and currency check exist', async () => {
        await expect(env.DB.prepare("UPDATE users SET currency = 'USD' WHERE id = 1").run()).rejects.toThrow();
    });
});
//# sourceMappingURL=worker.test.js.map