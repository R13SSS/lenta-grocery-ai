-- 0001_foundation.sql — Phase 03 Foundation schema (D1 / SQLite, STRICT tables).
-- Money columns (from Phase 04 on) are INTEGER kopecks with domain CHECKs; timestamps are ISO-8601 UTC TEXT.

CREATE TABLE app_meta (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;

INSERT INTO app_meta (key, value) VALUES ('schema_version', '1');

-- Single-owner application; the row exists from the first migration.
CREATE TABLE users (
  id           INTEGER PRIMARY KEY,
  display_name TEXT    NOT NULL,
  timezone     TEXT    NOT NULL DEFAULT 'Europe/Moscow',
  currency     TEXT    NOT NULL DEFAULT 'RUB' CHECK (currency = 'RUB'),
  created_at   TEXT    NOT NULL
) STRICT;

INSERT INTO users (id, display_name, created_at) VALUES (1, 'owner', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'));

-- Browser sessions. Only the SHA-256 hash of the session token is stored (ADR-022).
CREATE TABLE sessions (
  token_hash   TEXT    PRIMARY KEY CHECK (length(token_hash) = 64),
  user_id      INTEGER NOT NULL REFERENCES users (id),
  created_at   TEXT    NOT NULL,
  expires_at   TEXT    NOT NULL,
  last_seen_at TEXT    NOT NULL,
  user_agent   TEXT
) STRICT;

CREATE INDEX sessions_expires_at ON sessions (expires_at);

-- Login throttling: failed attempts per 15-minute window (single-owner app → global counter).
CREATE TABLE auth_failures (
  window_start TEXT    PRIMARY KEY,
  failures     INTEGER NOT NULL CHECK (failures >= 0)
) STRICT;
