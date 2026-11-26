# DATABASE_SCHEMA — Lenta Grocery AI

| Field | Value |
|---|---|
| Engine | Cloudflare D1 (SQLite), database `lga-db` |
| Migrations | `packages/infra-db/migrations/*.sql`, applied by CI (`wrangler d1 migrations apply lga-db --remote`) and in tests (`applyD1Migrations`) |
| Schema version | 2 (`app_meta.schema_version`) |

## Rules

1. All tables are `STRICT` (type errors are rejected — tested).
2. Money: `INTEGER` kopecks only, with domain `CHECK`s; `SUM()` only on INTEGER columns (overflow raises — tested); `TOTAL()`/`AVG()`/`REAL` forbidden for money (CI grep for `REAL` money columns).
3. Timestamps: canonical ISO-8601 UTC `TEXT` (`…Z`, millisecond precision) → lexicographic order equals time order. Lenta source strings are stored verbatim next to parsed values (from Phase 04).
4. Secrets are never stored; bearer tokens only as SHA-256 hex (64 chars, `CHECK`).
5. Migrations are append-only; a released migration is never edited.

## Tables (migration 0001_foundation)

| Table | Columns | Notes |
|---|---|---|
| `app_meta` | `key TEXT PK`, `value TEXT` | `schema_version` |
| `users` | `id INTEGER PK`, `display_name`, `timezone` (default `Europe/Moscow`), `currency` (`CHECK = 'RUB'`), `created_at` | Single owner row `id = 1` |
| `sessions` | `token_hash TEXT PK CHECK(len 64)`, `user_id → users`, `created_at`, `expires_at`, `last_seen_at`, `user_agent` | Index on `expires_at`; expired rows deleted on login |
| `auth_failures` | `window_start TEXT PK`, `failures INTEGER CHECK ≥ 0` | 15-minute windows; rows older than 24 h deleted |

## Migration 0002_user_store

`users.lenta_store_id INTEGER` (CHECK > 0) and `users.city TEXT`; owner row set to store 46, «Санкт-Петербург» (store verified via the public Integration API in Phase 01). Used by the header location and catalog prices (Phase 06).

## Planned (next phases, per ARCHITECTURE_PROPOSAL §5.2)

Phase 04: `ingest_tokens`, `raw_receipts` (UNIQUE `payload_sha256`), `receipts` (UNIQUE `content_fingerprint`, `identity_status`), `receipt_lines`, `stores`, `sync_runs`, `work_units`. Phase 05: `month_summaries`, `monthly_budgets`, `ledger_adjustments`, `widget_tokens`. Phase 06: `products`, `product_identifiers`, `price_observations`, shopping/pantry tables.
