-- Phase 04 — receipt ingestion from the owner's iPhone (ADR-021, ADR-024).
-- Money: integer kopecks only. Timestamps: canonical ISO-8601 UTC strings (lexicographic = time order).

-- Write-only bearer tokens for the iPhone sync script. Only SHA-256 hashes are stored.
CREATE TABLE ingest_tokens (
  id            INTEGER PRIMARY KEY,
  token_hash    TEXT    NOT NULL UNIQUE CHECK (length(token_hash) = 64),
  user_id       INTEGER NOT NULL REFERENCES users(id),
  label         TEXT    NOT NULL CHECK (length(label) BETWEEN 1 AND 60),
  created_at    TEXT    NOT NULL,
  last_used_at  TEXT,
  revoked_at    TEXT
) STRICT;

CREATE TABLE ingest_runs (
  id              INTEGER PRIMARY KEY,
  user_id         INTEGER NOT NULL REFERENCES users(id),
  token_id        INTEGER NOT NULL REFERENCES ingest_tokens(id),
  client_version  TEXT    NOT NULL,
  started_at      TEXT    NOT NULL,
  finished_at     TEXT,
  status          TEXT    NOT NULL CHECK (status IN ('running', 'ok', 'reauth_required', 'error')),
  window_start    TEXT,
  window_end      TEXT,
  listed          INTEGER NOT NULL DEFAULT 0 CHECK (listed >= 0),
  requested       INTEGER NOT NULL DEFAULT 0 CHECK (requested >= 0),
  imported        INTEGER NOT NULL DEFAULT 0 CHECK (imported >= 0),
  unchanged       INTEGER NOT NULL DEFAULT 0 CHECK (unchanged >= 0),
  conflicts       INTEGER NOT NULL DEFAULT 0 CHECK (conflicts >= 0),
  failed          INTEGER NOT NULL DEFAULT 0 CHECK (failed >= 0),
  error_code      TEXT,
  message         TEXT
) STRICT;

CREATE INDEX ingest_runs_user_started ON ingest_runs(user_id, started_at);

CREATE TABLE receipts (
  id                     INTEGER PRIMARY KEY,
  user_id                INTEGER NOT NULL REFERENCES users(id),
  source                 TEXT    NOT NULL CHECK (source = 'lenta'),
  source_receipt_id      TEXT    NOT NULL,
  fingerprint            TEXT    NOT NULL CHECK (length(fingerprint) = 64),
  parser_version         INTEGER NOT NULL CHECK (parser_version >= 1),
  purchased_at_utc       TEXT    NOT NULL,
  source_datetime        TEXT    NOT NULL,
  source_date            TEXT    NOT NULL,
  local_date             TEXT    NOT NULL,
  accounting_month       TEXT    NOT NULL CHECK (length(accounting_month) = 7),
  store_title            TEXT    NOT NULL,
  store_address          TEXT,
  store_type             TEXT,
  market_type            TEXT,
  pay_sum_kop            INTEGER NOT NULL CHECK (pay_sum_kop BETWEEN 0 AND 100000000000),
  saving_kop             INTEGER NOT NULL CHECK (saving_kop BETWEEN 0 AND 100000000000),
  saving_lenta_kop       INTEGER NOT NULL CHECK (saving_lenta_kop BETWEEN 0 AND 100000000000),
  loyalty_applied_centi  INTEGER NOT NULL,
  loyalty_points_centi   INTEGER NOT NULL,
  line_count             INTEGER NOT NULL CHECK (line_count >= 1),
  imported_at            TEXT    NOT NULL,
  ingest_run_id          INTEGER REFERENCES ingest_runs(id),
  UNIQUE (user_id, source, source_receipt_id)
) STRICT;

CREATE INDEX receipts_user_month ON receipts(user_id, accounting_month, purchased_at_utc);

CREATE TABLE receipt_lines (
  receipt_id              INTEGER NOT NULL REFERENCES receipts(id) ON DELETE CASCADE,
  line_no                 INTEGER NOT NULL CHECK (line_no >= 1),
  product_id              TEXT    NOT NULL,
  name                    TEXT    NOT NULL,
  is_weighted             INTEGER NOT NULL CHECK (is_weighted IN (0, 1)),
  quantity_milli          INTEGER NOT NULL CHECK (quantity_milli > 0),
  unit_price_kop          INTEGER NOT NULL CHECK (unit_price_kop >= 0),
  unit_price_weight_kop   INTEGER NOT NULL CHECK (unit_price_weight_kop >= 0),
  position_value_kop      INTEGER NOT NULL CHECK (position_value_kop >= 0),
  image_url               TEXT,
  PRIMARY KEY (receipt_id, line_no)
) STRICT;

CREATE INDEX receipt_lines_product ON receipt_lines(product_id);

-- Same Lenta id arrived with different content: the original stays, the conflict is surfaced.
CREATE TABLE receipt_conflicts (
  id                    INTEGER PRIMARY KEY,
  user_id               INTEGER NOT NULL REFERENCES users(id),
  source_receipt_id     TEXT    NOT NULL,
  existing_fingerprint  TEXT    NOT NULL,
  incoming_fingerprint  TEXT    NOT NULL,
  detected_at           TEXT    NOT NULL,
  ingest_run_id         INTEGER REFERENCES ingest_runs(id),
  UNIQUE (user_id, source_receipt_id, incoming_fingerprint)
) STRICT;

-- Receipts the parser refused (excluded from totals; re-requested on every sync).
CREATE TABLE receipt_parse_failures (
  user_id            INTEGER NOT NULL REFERENCES users(id),
  source_receipt_id  TEXT    NOT NULL,
  code               TEXT    NOT NULL,
  message            TEXT    NOT NULL,
  parser_version     INTEGER NOT NULL,
  first_seen_at      TEXT    NOT NULL,
  last_seen_at       TEXT    NOT NULL,
  attempts           INTEGER NOT NULL DEFAULT 1 CHECK (attempts >= 1),
  PRIMARY KEY (user_id, source_receipt_id)
) STRICT;

CREATE TABLE sync_state (
  user_id               INTEGER PRIMARY KEY REFERENCES users(id),
  last_attempt_at       TEXT,
  last_success_at       TEXT,
  last_status           TEXT CHECK (last_status IS NULL OR last_status IN ('running', 'ok', 'reauth_required', 'error')),
  last_error_code       TEXT,
  reauth_required       INTEGER NOT NULL DEFAULT 0 CHECK (reauth_required IN (0, 1)),
  consecutive_failures  INTEGER NOT NULL DEFAULT 0 CHECK (consecutive_failures >= 0),
  last_client_version   TEXT
) STRICT;

INSERT INTO sync_state (user_id) VALUES (1);

UPDATE app_meta SET value = '3' WHERE key = 'schema_version';
