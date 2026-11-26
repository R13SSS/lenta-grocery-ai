export interface Env {
  /** D1 database `lga-db` (system of record). */
  DB: D1Database;
  /** Static assets (apps/web/public). */
  ASSETS: Fetcher;
  /** Hex SHA-256 verifier of the owner password (`lga-owner-password-v1:` + password). Set from CI. */
  OWNER_PASSWORD_SHA256?: string;
  /** Workers AI (free allocation) — third-party recipe model, never Claude. Absent in tests. */
  AI?: Ai;
  /** Optional override of the recipe model id. */
  AI_MODEL?: string;
  /** Build/version label injected at deploy time. */
  APP_VERSION?: string;
}
