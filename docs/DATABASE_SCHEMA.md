# DATABASE_SCHEMA — Lenta Grocery AI

| Field | Value |
|---|---|
| Engine | Cloudflare D1 (SQLite), database `lga-db` |
| Migrations | `packages/infra-db/migrations/*.sql`, applied by CI (`wrangler d1 migrations apply lga-db --remote`) and in tests (`applyD1Migrations`) |
| Schema version | 13 (`app_meta.schema_version`) |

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

## Migration 0003_receipts (Phase 04)

| Table | Key columns | Notes |
|---|---|---|
| `ingest_tokens` | `id PK`, `token_hash UNIQUE CHECK(len 64)`, `user_id`, `label`, `created_at`, `last_used_at`, `revoked_at` | iPhone write-only tokens; plaintext shown once |
| `ingest_runs` | `id PK`, `token_id`, `client_version`, `status CHECK IN (running, ok, reauth_required, error)`, window, counters `listed/requested/imported/unchanged/conflicts/failed`, `error_code`, `message` | One row per phone sync |
| `receipts` | `id PK`, `UNIQUE(user_id, source, source_receipt_id)`, `fingerprint CHECK(len 64)`, `parser_version`, `purchased_at_utc`, `source_datetime`, `source_date`, `local_date`, `accounting_month`, store fields, `pay_sum_kop`, `saving_kop`, `saving_lenta_kop` (INTEGER, `0..1e11`), `loyalty_applied_centi`, `loyalty_points_centi`, `line_count ≥ 1`, `imported_at`, `ingest_run_id` | Index `(user_id, accounting_month, purchased_at_utc)` |
| `receipt_lines` | `PK(receipt_id, line_no)`, `product_id`, `name`, `is_weighted 0/1`, `quantity_milli > 0`, `unit_price_kop`, `unit_price_weight_kop`, `position_value_kop ≥ 0`, `image_url` | `ON DELETE CASCADE`; product ids repeat within a receipt, so `line_no` is the key |
| `receipt_conflicts` | `UNIQUE(user_id, source_receipt_id, incoming_fingerprint)` | Same Lenta id, different content; original kept |
| `receipt_parse_failures` | `PK(user_id, source_receipt_id)`, `code`, `message`, `parser_version`, `attempts` | Excluded from totals; cleared when a later sync imports the receipt |
| `sync_state` | `user_id PK`, `last_attempt_at`, `last_success_at`, `last_status`, `last_error_code`, `reauth_required 0/1`, `consecutive_failures`, `last_client_version` | Single row for the owner |

## Migration 0004_sync_diagnostics

`ingest_runs.client_context` (`app`/`shortcuts`/`widget`/`other`), `ingest_runs.diag` (≤ 300 chars, cookie names and flags only), `sync_state.full_sync_completed_at` (set by the first clean 400-day sync).

Money invariant enforced before insert: Σ `position_value_kop` = `pay_sum_kop` for every receipt.

## Migration 0005_catalog_basket

| Table | Key columns | Notes |
|---|---|---|
| `products` | `product_id TEXT PK`, `name`, `image_url`, `is_weight`, `package_label`, `gross_grams`, `category_id`, `updated_at` | Catalog metadata cache (also receipt-line images) |
| `price_observations` | `id PK`, `product_id → products`, `store_id`, `channel`, `observed_at`, `unit_price_kop`, `unit_regular_kop`, `pack_price_kop` (INTEGER kopecks), `is_promo`, `is_loyalty_price`, `in_stock` | Append-only dated history; index `(product_id, observed_at)` |
| `basket_items` | `PK(user_id, product_id)`, `quantity_milli` (1…1 000 000), `added_at`, `updated_at` | Owner's shopping list |

## Migration 0006_owner_store_10

Owner's store corrected from 46 (delivery hub) to 10 (hypermarket ТК10). Schema 6.

## Migration 0007_budget_recipes (MVP)

| Table | Key columns | Notes |
|---|---|---|
| `monthly_budgets` | `PK(user_id, month)`, `month` = `'default'` or `YYYY-MM`, `amount_kop` | Month row overrides default |
| `user_preferences` | `user_id PK`, `food_notes ≤ 500`, `servings 1..12` | Sent to the recipe model |
| `recipes` | `id PK`, `user_id`, `source` (model id), title/summary/time/servings/difficulty/kcal, `tags_json`, `ingredients_json`, `steps_json` (validated JSON), `status new/liked/disliked`, `in_plan`, `rating 1..5`, `decided_at` | Third-party model output; never prices |
| `recipe_products` | `PK(recipe_id, ingredient_idx)`, `product_id → products` (NULL = not found), `quantity_milli`, `resolved_store_id` (migration 0012) | Deterministic ingredient → Lenta product match, re-resolved when selected store changes |
| `ai_usage` | `day PK`, `calls`, `failures` | Daily cap (9 text-model invocations) reserved before each model call |

Schema 7.

## Migration 0008_recipe_images

`recipes.photo_prompt` (English dish description from the text model, ≤ 400), table `recipe_images` (`recipe_id PK → recipes ON DELETE CASCADE`, `model`, `mime`, `data_b64` — base64 JPEG as returned by the model, ≤ 1.8 MB), `ai_usage.images` (daily image cap: 10 generations/day). Schema 8.

## Migration 0009_image_style

`recipe_images.style_version` (default 1); photos below the current style (2: klein-4b + English description) are regenerated once on request. Schema 9.

## Migration 0010_demo_promo_insights

`user_preferences.presentation_mode` (0/1); `promo_snapshots` (`store_id PK`, `fetched_at`, `items_json` — versioned `{v, items}`); `events` (`user_id`, `at`, `type` ∈ recipes_generated / recipe_liked / recipe_disliked / recipe_to_basket / plan_to_basket / ingredient_to_basket / substitution, `recipe_id`, `items`, `amount_kop`, `own_brand_items`, `promo_items`, `savings_kop` — integer kopecks; index `(user_id, type, at)`). Deletes undecided early test recipes with < 5 ingredients. Schema 10.

## Migration 0011 — recipe source drafts

`recipe_source_drafts`: user-submitted Schema.org recipe metadata and raw ingredient/instruction payloads, with explicit content permission and manual review status. No crawling or automatic approval. Schema 11.

## Migration 0012 — store-specific recipe matches

Adds nullable `recipe_products.resolved_store_id`. Legacy matches with NULL are deliberately treated as unresolved and re-fetched against the selected store. Schema 12.

## Migration 0013 — store-specific baskets

Rebuilds `basket_items` with `store_id INTEGER NOT NULL` and primary key `(user_id, product_id, store_id)`. Existing rows are assigned to the user's selected store (fallback ID 10). Adds indexes for user/store basket reads, latest price observations by store/product, and recipe resolution by store. Schema 13.

## Current invariants

- Basket contents and basket prices are scoped to the user's currently selected store; another store's basket remains saved and is restored when the user switches back.
- Recipe-to-product matches are scoped to the selected store; stale mappings from another store are not returned in recipe details or weekly plans.
- The API currently defaults an unset store ID to 10. A user-facing store-selection flow is not yet documented as complete; do not assume that store switching is available in the UI merely because the data model supports it.
- Budget and receipt totals remain user/month scoped; receipts preserve the physical store recorded on the receipt and are not rewritten when the catalog store changes.
