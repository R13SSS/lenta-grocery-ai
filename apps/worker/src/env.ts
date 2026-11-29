export interface Env {
  /** D1 database `lga-db` (system of record). */
  DB: D1Database;
  /** Static assets (apps/web/public). */
  ASSETS: Fetcher;
  /** Hex SHA-256 verifier of the owner password (`lga-owner-password-v1:` + password). Set from CI. */
  OWNER_PASSWORD_SHA256?: string;
  /** Workers AI binding; inference is disabled unless AI_ENABLED is explicitly set to "true". */
  AI?: Ai;
  /** Fail-closed opt-in to AI inference. Default is false; see docs/phase06/COST_GUARD.md. */
  AI_ENABLED?: string;
  /** Optional override of the recipe model id. */
  AI_MODEL?: string;
  /** Build/version label injected at deploy time. */
  APP_VERSION?: string;
}

export function isAiEnabled(env: Pick<Env, 'AI_ENABLED'>): boolean {
  return env.AI_ENABLED === 'true';
}
