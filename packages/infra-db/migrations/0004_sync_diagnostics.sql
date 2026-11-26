-- Phase 04 hardening — diagnostics from the phone and full-history backfill tracking.
-- client_context: where the script ran (app / shortcuts / widget / other).
-- diag: short, sanitized technical note from the phone (cookie NAMES only, never values).
ALTER TABLE ingest_runs ADD COLUMN client_context TEXT CHECK (client_context IS NULL OR client_context IN ('app', 'shortcuts', 'widget', 'other'));
ALTER TABLE ingest_runs ADD COLUMN diag TEXT CHECK (diag IS NULL OR length(diag) <= 300);

-- Set when a sync covering the long first-sync window finished without errors. Until then every
-- sync re-lists the long window, so receipts missed by a failed first run are fetched later.
ALTER TABLE sync_state ADD COLUMN full_sync_completed_at TEXT;

UPDATE app_meta SET value = '4' WHERE key = 'schema_version';
