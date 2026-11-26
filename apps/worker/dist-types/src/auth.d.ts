import type { Env } from './env.js';
export declare const SESSION_COOKIE = "lga_session";
export declare const SESSION_TTL_SECONDS: number;
export declare const LOGIN_WINDOW_MINUTES = 15;
export declare const LOGIN_MAX_FAILURES = 5;
export type LoginResult = {
    kind: 'ok';
    token: string;
    expiresAt: string;
} | {
    kind: 'not_configured';
} | {
    kind: 'throttled';
    retryAfterSeconds: number;
} | {
    kind: 'invalid';
};
export declare function nowIso(nowMs?: number): string;
export declare function login(env: Env, password: string, userAgent: string | null, nowMs?: number): Promise<LoginResult>;
export interface SessionInfo {
    userId: number;
    expiresAt: string;
    tokenHash: string;
}
export declare function readSession(env: Env, token: string | undefined, nowMs?: number): Promise<SessionInfo | null>;
export declare function logout(env: Env, token: string | undefined): Promise<void>;
export declare function sessionCookie(token: string, maxAgeSeconds: number): string;
export declare function clearedSessionCookie(): string;
//# sourceMappingURL=auth.d.ts.map