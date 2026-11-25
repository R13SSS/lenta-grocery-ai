# ARCHITECTURE_PROPOSAL — Lenta Grocery AI

| Field | Value |
|---|---|
| Document status | **Proposal**, version **1.3** (Phase 01.2). Nothing is implemented. |
| Date | 2026-11-26 |
| Basis | TECHNICAL_FEASIBILITY.md (evidence), PHASE01_AUDIT_REPORT.md (corrections) |

## Revision history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-25 | Initial proposal: Russian VPS + PostgreSQL primary, Cloudflare fallback, GigaChat primary AI, Yandex paid fallback. |
| 1.1 | 2026-11-25 | Lenta receipt endpoints captured → identifier-based matching. Owner answers (no paid VPS, no-VPN optional) → Cloudflare Workers Free + D1 primary, GitHub Actions secondary, Workers AI primary AI. |
| 1.2 | 2026-11-26 | Audit corrections: money as JS safe-integer `number` (D1 binding has no BigInt); CPU-bounded work-unit pipeline (Cron only enqueues; Queue consumers process); GitHub Actions explicitly non-guaranteed and only secondary; deprecated Workers AI model removed; GigaChat eligibility UNVERIFIED and batch-only; composite receipt identity without unverified uniqueness; dedicated Lenta timestamp parser; refunds pending evidence; separate keys per runtime with rotation procedure; zero-cost controls made explicit. |
| 1.3 | 2026-11-26 | Phase 01.2: owner confirmed **strict 0 RUB/month for all services** (OPEN-Q6 resolved, ADR-005b ACCEPTED); R2 and Cloudflare Email Sending marked not approved; notifications → Web Push + in-app; account readiness verified (see ENVIRONMENT_READINESS.md). v1.2 preserved in `history/v1.2/`. |

## 1. Architectural drivers

1. Cloud-only, single user, low traffic.
2. **Strict maximum total budget: 0 RUB/month for all services** (owner, confirmed in Phase 01.2 brief, 2026-11-26; ADR-005b ACCEPTED). Only genuinely free plans/allowances; no payment methods, trials, promotional credits, paid overages or paid fallbacks; quota exhaustion → controlled unavailable/degraded state (§10).
3. Lenta personal-account integration is undocumented and fronted by Qrator → isolated, replaceable, rate-limited, observable.
4. Geography: no-VPN access from Russia is desirable, not required (owner, 2026-11-25). Cloudflare reachability from Russia is degraded.
5. Financial correctness outranks features.
6. One maintainer → modular monolith, minimal dependencies.

## 2. Deployment (primary, free tiers only)

| Component | Service | Role | Key documented limits (Free) |
|---|---|---|---|
| API + SPA | Cloudflare Worker (static assets, same origin) | REST API, React PWA | 100,000 requests/day; **10 ms CPU per HTTP request** |
| Scheduler (primary) | Cloudflare Cron Triggers | Enqueue work units, detect missed runs | 5 Cron Triggers/account; **10 ms CPU per Cron run** |
| Work execution | **Cloudflare Queues** consumer (same Worker) | Run one work unit per message | 10,000 operations/day on Free; consumer CPU 30 s default (docs state limits apply to Free and Paid — **to be measured in Phase 02**); 24 h retention |
| Database | Cloudflare D1 (SQLite, STRICT tables) | System of record | 500 MB/db; 5 M rows read and 100k rows written per day — queries fail when exceeded (enforced) |
| Small state | Workers KV | Feature flags, cached widget summary | — |
| AI (interactive) | Workers AI | Recipe generation | 10,000 Neurons/day; on Free, operations fail with an error when exceeded |
| Secondary runner | GitHub Actions (private repo, `workflow_dispatch` + optional schedule) | Lenta-sync fallback if Qrator rejects Cloudflare egress; GigaChat **batch** jobs; encrypted backups | Schedules can be delayed or dropped; must be on default branch; 2,000 Linux min/month on GitHub Free |
| Browser (re-auth assistance only) | Browser Run Free (10 browser-min/day) or Playwright inside an Actions job | Not used in steady state | — |

```mermaid
flowchart LR
  subgraph Phone["iPhone"]
    PWA["PWA (React)"]
    W["Scriptable widget"]
  end
  subgraph CF["Cloudflare (Free)"]
    API["Worker: API + SPA<br/>(10 ms CPU)"]
    CR["Cron: enqueue + watchdog<br/>(10 ms CPU)"]
    Q[["Queue: work units"]]
    C["Queue consumer:<br/>one unit per message"]
    DB[("D1")]
    KV[("KV")]
    WAI["Workers AI"]
  end
  subgraph GH["GitHub Actions (secondary, best-effort)"]
    GS["sync fallback"]
    GG["GigaChat batch"]
    GB["encrypted backup"]
  end
  L1["lenta.com account API"]
  L2["integration.api.lenta.com"]
  G["GigaChat API"]

  PWA --> API
  W -->|"widget token"| API
  API --> DB
  API --> KV
  API --> WAI
  CR --> Q --> C
  C --> DB
  C -->|"tokens, low rate"| L1
  C --> L2
  API -.->|"workflow_dispatch"| GS & GG
  GS -.-> L1
  GS -.->|"POST /internal/ingest (scoped token)"| API
  GG --> G
  GG -.->|"POST /internal/ai-results (scoped token)"| API
  GB -.->|"D1 read-only token"| DB
```

**Owner actions:** Cloudflare account (Workers Free, no payment method) and private repository `lenta-grocery-ai` — **done and verified 2026-11-26** (ENVIRONMENT_READINESS.md). Still open: scoped Cloudflare API token at Phase 02 start (OWNER-A5); optional GigaChat registration (eligibility UNVERIFIED).

**If Qrator rejects both Cloudflare and GitHub-runner egress (Phase 02):** no free cloud path to the Lenta account exists → escalate as a project blocker. Options then require an owner decision (paid Russian host, or relaxing cloud-only). Not silently accepted.

## 3. Module structure (modular monolith)

```
apps/
  worker/            # composition root: HTTP routes, Cron handler, Queue consumer
  web/               # React + Vite PWA
  actions/           # GitHub Actions entry points (sync fallback, GigaChat batch, backup)
packages/
  shared/            # Zod schemas, DTOs, Money/Quantity types (server + web)
  money/             # safe-integer kopeck arithmetic, decimal parsing, formatting
  lenta-time/        # dedicated Lenta timestamp parser (§7.3)
  domain-receipts/   # receipt aggregate, identity, reconciliation, dedup
  domain-catalog/    # products, identifiers, price observations
  domain-matching/   # identifier-first matching
  domain-budget/     # months, budgets, deterministic forecast
  domain-recipes/    # recipes, feedback, preferences
  domain-shopping/   # lists, pantry, package rounding, estimates
  integration-lenta-account/  # port + HTTP adapter (+ browser re-auth helper)
  integration-lenta-catalog/  # port + Integration API adapter
  integration-ai/             # port + Workers AI adapter, GigaChat batch adapter, null adapter
  infra-db/          # Kysely (D1 dialect) repositories, migrations (STRICT tables)
  infra-jobs/        # work units, leases, retries, watchdog
  infra-crypto/      # envelope encryption, key versions
  infra-notify/      # notification port (channel OPEN-D8)
```

Domain packages contain no I/O; integrations are reached only through ports. Library choices to confirm in Phase 03: Hono, Zod, Kysely, Vitest with workerd/Miniflare, React Router + TanStack Query.

## 4. Bounded processing pipeline (Workers Free CPU model)

Workers Free gives **10 ms CPU per HTTP request and per Cron run**; network/D1 waits do not count; JSON parsing, hashing and crypto do; consistent overruns end in Error 1102. Therefore:

### 4.1 Rules

1. **Cron handler only enqueues and watches.** It reads one row (`integration_accounts`), decides what is due, writes ≤ a few `work_units` rows, sends ≤ a few Queue messages. No Lenta calls, no parsing, no crypto.
2. **One work unit per Queue message.** Unit types:

| Unit | Does | Writes |
|---|---|---|
| `LIST_PAGE(window, offset)` | decrypt token, GET purchase list page (limit ≤ 8), compare ids with known receipts | new `FETCH_DETAIL` units; `sync_cursor` |
| `FETCH_DETAIL(sourceId, sourceDate)` | GET receipt detail, store raw text + SHA-256 | `raw_receipts` (idempotent insert) + `PARSE_RECEIPT` unit |
| `PARSE_RECEIPT(rawId)` | parse raw JSON → money/timestamps → receipt + lines; reconciliation | `receipts`, `receipt_lines` in one `db.batch()` |
| `REFRESH_SUMMARY(month)` | SQL aggregation only | `month_summaries` (+ KV copy for widget) |
| `CATALOG_PRICE(productIds ≤ 20)` | Integration API call(s) | `price_observations` |
| `TOKEN_REFRESH` | refresh Lenta token (when Phase 02 shows how) | rotated ciphertext |

3. **Idempotency:** every unit has `idempotency_key` (e.g., `FETCH_DETAIL:lenta:10/45/245/307:2026-11-25`); `work_units` has UNIQUE(`idempotency_key`); all inserts use `INSERT … ON CONFLICT DO NOTHING` or compare-and-set on `status`.
4. **Leases and retries:** unit states `PENDING → LEASED → DONE | RETRY | FAILED`; lease expiry 5 min; exponential back-off with jitter (30 s → 2 min → 8 min → 30 min → 2 h; max 6 attempts); `403/429` from Lenta pauses the whole integration (`BLOCKED_BY_EDGE`), not just the unit.
5. **Resumability:** cursors (`sync_cursor`, backfill offset) live in D1; any crash resumes from the last committed unit.
6. **HTTP API stays cheap:** dashboards read precomputed `month_summaries`; the widget reads a KV/D1 snapshot; list endpoints are SQL-paginated. No heavy loops in request handlers.
7. **Escalation path:** if measurement shows a unit type exceeding the budget in Queue consumers too (e.g., if Free consumers turn out to be limited to 10 ms in practice), that unit type moves to GitHub Actions and posts results through `/internal/ingest`.

### 4.2 Measurable acceptance (Phase 02 spike, then Phase 04)

| Metric (from Workers analytics `cpuTime` / invocation outcome) | Target |
|---|---|
| Cron handler CPU p99 | ≤ 3 ms |
| HTTP API CPU p99 (all routes, 7-day trial) | ≤ 5 ms |
| Queue consumer CPU per unit p99 (each unit type) | ≤ 50 % of the measured applicable limit |
| Invocations with outcome `exceededCpu` | 0 over a 14-day trial |
| D1 rows read/written per day | ≤ 10 % of Free limits |
| Queue operations per day | ≤ 20 % of 10,000 |

### 4.3 Scheduling and missed-run handling

- **Primary scheduler: Cloudflare Cron** (subject to Phase 02 verification), e.g. every 30 min 07:00–24:00 MSK and hourly at night.
- **Watchdog** (same Cron run): if `last_success_at` of the Lenta integration is older than 6 h → enqueue an immediate `LIST_PAGE`; if older than 24 h → notify owner and, if the Cloudflare path is failing with `BLOCKED_BY_EDGE`, request a GitHub Actions `workflow_dispatch` run.
- **GitHub Actions is best-effort**: schedules can be delayed or dropped and run only from the default branch → never the primary scheduler; manual `workflow_dispatch` is always available; workflows live on `main`.
- **Visibility:** app header and widget show `lastSuccessfulSyncAt` and integration state; no SLA is promised. Phase 04 measures the actual delay distribution (purchase time → import time) and reports it.

## 5. Conceptual data model

### 5.1 Representation rules

- **Money:** integer kopecks as JavaScript `number`, valid only if `Number.isSafeInteger(x)`; stored in `INTEGER` columns of **STRICT** tables; `CHECK (amount BETWEEN -100000000000 AND 100000000000)` (±1 billion ₽) as a domain bound well inside the safe range. BigInt is **not** used (D1 binding does not support it).
- **Quantities:** integer **milli-units** as safe-integer `number` with `unit ∈ {pcs, kg, g, l, ml}` (Lenta weighed goods arrive in kg with 2 decimals → milli-kg integer).
- **Timestamps:** canonical UTC instant as ISO-8601 `TEXT` (`…Z`) plus the original source string and the derived local date/month (§7.3).
- **SQL aggregation:** `SUM()` only on INTEGER columns (SQLite raises an error on integer overflow); `TOTAL()`/`AVG()` forbidden for money.

### 5.2 Entities

| Entity | Purpose | Key constraints |
|---|---|---|
| `users` | Owner | `timezone` default `Europe/Moscow`, `currency` `RUB` |
| `integration_accounts` | Lenta connection | `state ∈ {ACTIVE, REAUTH_REQUIRED, BLOCKED_BY_EDGE, DISABLED}`, `credential_ciphertext`, `credential_key_version`, `last_success_at`, `last_attempt_at` |
| `work_units` | Job pipeline | UNIQUE(`idempotency_key`), `status`, `attempts`, `next_attempt_at`, `lease_until` |
| `sync_runs` | Run history | counts, error class; no secrets |
| `stores` | Lenta stores | UNIQUE(`provider`, `external_store_id`) where id is verified (Integration API `id`); `alias_id`, `title` (`ТК10`) |
| `raw_receipts` | Verbatim source payload text | UNIQUE(`payload_sha256`); `source_id` (e.g. `10/45/245/307`), `source_date`, `fetched_at`; immutable |
| `receipts` | Parsed header | **No UNIQUE on `source_id` alone** (unverified). Fields: `identity_key` (= `lenta:{source_id}/{source_date}`), `content_fingerprint` (SHA-256 of canonical identity + `PaySum` + sorted lines), `raw_receipt_id`, `purchased_at_utc`, `purchased_at_source`, `local_date`, `accounting_month`, `store_id`, `paid_kopecks` (`PaySum`), `total_before_discount_kopecks` (`TotalPrice`), `saving_kopecks`, `vat_kopecks`, `reconciliation_status`, `identity_status ∈ {OK, CONFLICT}`, `document_type ∈ {SALE, REFUND_PENDING_EVIDENCE}`; UNIQUE(`content_fingerprint`) |
| `receipt_lines` | Lines | UNIQUE(`receipt_id`, `line_no`); `original_name` verbatim; `source_product_id` (Lenta catalog id); `qty_milli`, `unit`, `unit_price_kopecks`, `line_total_kopecks` (`PositionValue`, authoritative); `product_id`; `match_status` |
| `match_decisions` | Append-only matching audit | — |
| `products`, `product_identifiers`, `product_aliases` | Canonical products | UNIQUE(`type`, `value`) on identifiers, e.g. `LENTA_CATALOG_ID` |
| `price_observations` | Insert-only price points | `kind ∈ {CATALOG_REGULAR, CATALOG_PROMO, RECEIPT_ACTUAL}`, `channel`, `store_id`, `observed_at` |
| `month_summaries` | Precomputed analytics | UNIQUE(`user_id`, `month`) |
| `monthly_budgets` | Budgets | UNIQUE(`user_id`, `month`) |
| `ledger_adjustments` | Append-only corrections | reason required |
| `recipes`, `recipe_ingredients`, `recipe_feedback`, `user_preferences` | AI recipes | AI output with `provider`, `model_id`, `prompt_version` |
| `ai_jobs` | Async AI requests (batch) | `status ∈ {QUEUED, DISPATCHED, DONE, FAILED, QUOTA_EXHAUSTED}` |
| `shopping_lists`, `shopping_list_items`, `pantry_items` | Planning | estimates with source and timestamp |
| `widget_tokens` | Scriptable | `token_hash` UNIQUE, scope, revocation |
| `crypto_keys` | Key metadata (no key material) | `key_id`, `runtime`, `version`, `status ∈ {ACTIVE, DECRYPT_ONLY, RETIRED}` |

### 5.3 Receipt identity and deduplication

Observed: list `Id` = `10/45/245/307` (store alias / likely register / likely shift / likely receipt no.); UI URLs and the feedback API use `Id` + `/YYYY-MM-DD`. **Global uniqueness of `Id` alone is not established** (counters may reset across shifts, fiscal-drive replacement or years).

1. Identity key = `lenta:{Id}/{DeliveryDate}` (the form Lenta itself uses in URLs) — used for lookups, not as a hard uniqueness assumption.
2. Hard idempotency comes from **content**: `raw_receipts.payload_sha256` and `receipts.content_fingerprint` are UNIQUE → re-importing identical data is a no-op.
3. Same identity key with a different fingerprint → new raw version stored; receipt marked `identity_status = CONFLICT`; excluded from "actual" totals until resolved by the owner. Never merged or overwritten automatically.
4. Phase 04 adds a monitoring query for identity-key collisions; if none occur over a long period, the policy may be revisited by ADR.

### 5.4 Matching policy (identifier-first)

1. Lenta receipt line `Id` = Lenta catalog product id (VERIFIED for 4/4 checked) → `AUTO_CONFIRMED` via `product_identifiers(LENTA_CATALOG_ID)`.
2. Missing/unknown id → previously user-confirmed alias with compatible package size/unit → `AUTO_CONFIRMED`.
3. Otherwise candidate search (catalog search, brand token, package size, unit, category, price band) → `NEEDS_REVIEW` only.
4. User decisions recorded in `match_decisions` (append-only).
5. AI may suggest candidates for recipe ingredients but never sets `AUTO_CONFIRMED` and never touches amounts.

## 6. API design (conceptual)

Same-origin JSON under `/api/v1`, session cookie (`HttpOnly`, `Secure`, `SameSite=Strict`), CSRF token for mutations. Owner authentication: **passkeys (WebAuthn)** or **Cloudflare Access** (Zero Trust free plan) — decided in Phase 03; expensive password hashing is unsuitable under the 10 ms CPU budget.

| Endpoint | Purpose |
|---|---|
| `GET /api/v1/integration/lenta`, `POST …/sync`, `POST …/reauth/*` | State, manual sync, guided re-login |
| `GET /api/v1/receipts?month=YYYY-MM`, `GET /api/v1/receipts/{id}` | Receipts with provenance and status |
| `GET /api/v1/analytics/month/{month}`, `GET/PUT /api/v1/budgets/{month}` | Analytics from `month_summaries` |
| `POST /api/v1/recipes/generate` | Interactive (Workers AI) or creates an async `ai_job` (GigaChat batch) |
| `GET /api/widget/v1/summary` | Read-only snapshot, widget token |
| `POST /internal/ingest`, `POST /internal/ai-results` | GitHub Actions → Worker, separate scoped bearer tokens, write-only, schema-validated |

Widget response: all money as safe-integer kopecks plus preformatted strings; includes `lastSuccessfulSyncAt`, `integrationState`, `aiState`, `generatedAt`, `forecastMethod`.

## 7. Financial correctness specification

### 7.1 Money

| Rule | Detail |
|---|---|
| Type | Safe-integer kopecks (`number`), validated with `Number.isSafeInteger` at every boundary (parse, DB read, DB write, API in/out). |
| Arithmetic | Only via `money` package helpers (`add`, `sub`, `mulByInt`, `sum`) that re-check `Number.isSafeInteger` and the domain bound after each operation; throw on violation. No `*`/`/` on money outside helpers. |
| Decimal input (Lenta) | Lenta sends rubles as JSON numbers (`599.99`). Conversion: `String(value)` (shortest round-trip form) → regex `^-?\d+(\.\d{1,2})?$` → integer kopecks by digit concatenation. More than 2 fractional digits, exponent form or non-finite → reject the receipt (`PARSE_FAILED`). No `Math.round(x * 100)`. |
| Serialization | JSON integers (kopecks) + formatted string; never floats. |
| Display | Formatting (`1 234,56 ₽`) only in UI/widget. |

### 7.2 Receipts

| Rule | Detail |
|---|---|
| Authoritative values | `PositionValue` per line; `PaySum` per receipt. Never recompute `Price × Quantity` (weighed quantities are rounded by the source — VERIFIED). |
| Reconciliation | `MATCHED` iff Σ line kopecks = `PaySum` **and** `TotalPrice − Saving = PaySum` (32/32 observed); otherwise `MISMATCH`, shown, never auto-adjusted. |
| Discounts | Receipt-level `Saving` only; no per-line allocation. |
| Refunds | **Representation UNKNOWN.** The model reserves `document_type`, but refund ingestion is **pending evidence**: when a real refund occurs, capture its list/detail payloads (Phase 04+ procedure in IMPLEMENTATION_ROADMAP), write fixtures and implement. Until then, any payload with negative amounts or unknown structure → `PARSE_FAILED`, alert, excluded from totals. |
| Corrections | `ledger_adjustments`, append-only. |

### 7.3 Lenta timestamp parser (`lenta-time`)

Observed: `DeliveryDateTime = "2026-11-25T21:12:34Z"` for a purchase shown in the UI at 21:12 and listed before 23:01 MSK the same day → the wall-clock value is **Moscow local time**; the `Z` is misleading. `DeliveryDate = "2026-11-25"` is also provided.

Algorithm:
1. Require `DeliveryDateTime` to match `^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$` and `DeliveryDate` to match `^\d{4}-\d{2}-\d{2}$`; otherwise `PARSE_FAILED`.
2. Read the components as a **wall-clock time in `Europe/Moscow`** (fixed UTC+03:00, no DST since 2014 — encoded via the IANA zone, not a hard-coded offset).
3. `purchased_at_utc` = that wall-clock time converted to UTC (21:12:34 MSK → 18:12:34Z).
4. **Invariant:** date part of the source string must equal `DeliveryDate`. Violation → `PARSE_FAILED` + alert (also detects a future change by Lenta to real UTC).
5. `local_date` = source date; `accounting_month` = `YYYY-MM` of `local_date` in the user's configured time zone (default `Europe/Moscow`).
6. Generic `new Date(str)` / `Date.parse` on Lenta strings is **forbidden** (lint rule).
7. Original string always stored.

Required tests (Phase 03/04):

| Input `DeliveryDateTime` / `DeliveryDate` | Expected UTC instant | `local_date` | `accounting_month` |
|---|---|---|---|
| `2026-11-25T21:12:34Z` / `2026-11-25` | `2026-11-25T18:12:34Z` | 2026-11-25 | 2026-11 |
| `2026-11-30T23:59:59Z` / `2026-11-30` | `2026-11-30T20:59:59Z` | 2026-11-30 | **2026-11** (a generic UTC parser would wrongly give 2026-12 in MSK) |
| `2026-12-01T00:00:00Z` / `2026-12-01` | `2026-11-30T21:00:00Z` | 2026-12-01 | **2026-12** |
| `2026-12-31T23:30:00Z` / `2026-12-31` | `2026-12-31T20:30:00Z` | 2026-12-31 | 2026-12 |
| `2026-11-25T21:12:34Z` / `2026-11-26` | — | — | `PARSE_FAILED` (invariant) |
| `2026-11-25T21:12:34+03:00` | — | — | `PARSE_FAILED` (unexpected format → alert, parser review) |
| UI reconciliation fixture: captured receipt `10/45/245/307` | local time 21:12 equals UI "21:12" | | |

### 7.4 Months, budgets, forecasts

Month = `accounting_month` (above). Forecast deterministic and versioned (`linear-daily-average-v1`); AI never produces money values; estimates (shopping lists) kept separate from actuals.

## 8. Security and key management

### 8.1 Separate keys per runtime (least privilege)

| Key | Lives in | Purpose | Never in |
|---|---|---|---|
| `K_VAULT` (AES-256-GCM, versioned) | Cloudflare Worker secret | Encrypts Lenta tokens and other credentials at rest in D1 | GitHub |
| `K_ACTIONS_PRIV` (X25519 or RSA-OAEP private key) | GitHub Actions secret | Decrypts the Lenta credential envelope the Worker prepares for a fallback run | Cloudflare |
| `K_WORKER_PRIV` (paired public key in the Actions repo) | Cloudflare Worker secret | Lets Actions return rotated Lenta tokens encrypted to the Worker | GitHub |
| `INGEST_TOKEN`, `AI_RESULTS_TOKEN` (random, hashed in D1) | GitHub Actions secrets | Write-only calls to `/internal/*` | Cloudflare (only hashes) |
| `D1_BACKUP_READ_TOKEN` (Cloudflare API token, D1 read) | GitHub Actions secret | Nightly export | Worker |
| `BACKUP_AGE_PUBLIC` / private key | Public key in repo; **private key with the owner only** (offline) | Encrypt backups | Any runtime |
| `GIGACHAT_CREDENTIALS` | GitHub Actions secret | GigaChat batch | Cloudflare |
| `GH_DISPATCH_TOKEN` (fine-grained PAT: Actions write on this repo only) | Cloudflare Worker secret | `workflow_dispatch` | — |

Fallback credential flow: Worker decrypts the Lenta token with `K_VAULT`, re-encrypts it to `K_ACTIONS_PUB` for a single dispatched run (short TTL, single-use id), the run decrypts it in memory, posts results to `/internal/ingest`, and if tokens rotated, returns them encrypted to `K_WORKER_PUB`. GitHub never holds `K_VAULT` and never gets a D1 write token.

### 8.2 Rotation procedure

1. Generate new key version (`v{n+1}`), add as new secret; mark old `DECRYPT_ONLY` in `crypto_keys`.
2. A `REENCRYPT` work unit re-encrypts each ciphertext (one row per unit).
3. When no ciphertext references `v{n}`, delete the old secret; mark `RETIRED`.
4. Tokens (`INGEST_TOKEN`, widget tokens, PAT) are rotated by issuing new, then revoking old.
5. Rotation drill is part of Phase 08 acceptance; immediate rotation after any suspected leak.

### 8.3 Other controls

Zod validation of all inputs and external payloads; log allow-list (no headers/cookies/bodies of Lenta auth calls, no secrets in Actions logs, no `set -x`); strict CSP; secret scanning in CI; dependency review; widget token scope `widget:read`, rate-limited; Lenta etiquette (own account only, low rate, no parallelism, back-off, no CAPTCHA solving).

### 8.4 TLS

Certificate verification is **never** disabled anywhere (`NODE_TLS_REJECT_UNAUTHORIZED=0`, `verify_ssl_certs=False`, `rejectUnauthorized: false` are banned by lint/CI grep). GigaChat: the Russian Trusted Root CA (official source: gosuslugi.ru/crt) is committed as a public PEM with its SHA-256 fingerprint recorded; Actions jobs use Node's `NODE_EXTRA_CA_CERTS` (adds to, does not replace, the default roots) or the OS trust store (`update-ca-certificates`), and the job verifies the fingerprint before use.

## 9. AI execution model

| Mode | Provider | Behaviour |
|---|---|---|
| **Interactive** (seconds) | Workers AI, model candidates `@cf/google/gemma-4-26b-a4b-it` (primary candidate), `@cf/zai-org/glm-4.7-flash`, `@cf/openai/gpt-oss-20b` — final choice by Phase 07 Russian-language evaluation | Synchronous call from the API; Zod-validated JSON; app-level daily budget stops at 8,000 of the 10,000 free Neurons/day → `AI_UNAVAILABLE` until 00:00 UTC |
| **Asynchronous batch** (minutes, not guaranteed) | GigaChat Freemium via GitHub Actions — **eligibility UNVERIFIED** | Creates `ai_jobs`; Worker dispatches a workflow; results posted to `/internal/ai-results`; UI shows "being prepared", typical latency measured, no SLA; used e.g. to pre-fill a swipe deck overnight |
| None | — | Saved recipes and rule-based suggestions; all non-AI features unaffected |

Paid fallbacks: none. Models must be re-checked against the Workers AI catalog and deprecation changelog at each phase start.

## 10. Zero-cost controls

| Control | Mechanism | Evidence status |
|---|---|---|
| No paid Cloudflare plan | Stay on Workers Free; **no payment method added** to the account | Over-limit behaviour on Free = errors, not bills (Workers AI, D1 DOCUMENTED) |
| No paid Workers AI usage | Free has no paid rate; app budget cap at 8,000 Neurons/day | DOCUMENTED |
| D1 limits | Queries fail when daily limits exceeded on Free (enforced since 2026-09-01) | DOCUMENTED |
| Queues | 10,000 ops/day on Free; app keeps ≤ 20 % | DOCUMENTED (over-limit behaviour to verify) |
| GitHub Actions | Private repo within GitHub Free allowance; owner verifies spending limit = $0 and no payment method; jobs short and few | DOCUMENTED default $0 limit for monthly-billed accounts — verify in owner's settings |
| No paid AI fallback | Not implemented at all | Decision |
| No paid VPS, domain, R2, Email Sending, Workers Paid, paid AI | Not used; R2 requires an R2 subscription with paid overage (dashboard, 2026-11-26); Cloudflare Email Sending is listed under Workers Paid | Owner-confirmed 0 RUB; VERIFIED (dashboard) |
| Notifications | Web Push to the installed PWA (iOS 16.4+ Home Screen web apps support Web Push) + in-app banner + widget state; no paid messaging | DOCUMENTED (WebKit); delivery from Russia UNKNOWN |
| Quota exhaustion | Each integration has an explicit `QUOTA_EXHAUSTED` state with user-visible message and automatic retry after reset | Design |
| Free tiers may change | Re-verify limits at each phase start; adapters allow swapping providers | Risk R19 |

## 10.1 Failure modes

| Failure | Behaviour |
|---|---|
| Lenta session expired | `REAUTH_REQUIRED`, notify, existing data fully usable |
| Qrator block | `BLOCKED_BY_EDGE`, long back-off; if persistent, dispatch Actions fallback; notify |
| Unexpected receipt schema / timestamp invariant broken | Raw stored; `PARSE_FAILED`; alert; no partial money writes |
| Identity conflict | `CONFLICT`, excluded from totals, owner review |
| Free quota exhausted | `QUOTA_EXHAUSTED` / `AI_UNAVAILABLE` until reset; never paid |
| GitHub Actions delayed/dropped | Watchdog notices stale sync; manual dispatch; no data loss (cursor-based) |
| Cloudflare unreachable from user's network | Use VPN (accepted); widget shows cached values with timestamp |

## 11. Decisions summary

See RISKS_AND_DECISIONS.md (ADR-001 … ADR-019).
