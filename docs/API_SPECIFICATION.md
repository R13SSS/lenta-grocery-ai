# API_SPECIFICATION — Lenta Grocery AI

| Field | Value |
|---|---|
| Version | v1 (Phase 04) |
| Base | `https://lga-app.roflicht.workers.dev/api/v1` |
| Format | JSON; money = **integer kopecks** (`…Kop`), quantities = integer thousandths (`quantityMilli`), timestamps = ISO-8601 UTC |
| Errors | `{ "error": "<code>" }` with HTTP status |

## 1. Authentication

| Caller | Mechanism | Scope |
|---|---|---|
| Owner (browser) | Cookie `lga_session` (ADR-022). Mutations need same-origin `Origin` + `Content-Type: application/json` | Everything except `/ingest/*` |
| iPhone script | `Authorization: Bearer lgai_<43 chars>` (ADR-024). `Content-Type: application/json`; no `Origin` needed; cookies ignored | `/ingest/*` only |

## 2. iPhone ingest protocol

```
config ──► list ──► details × ⌈need/10⌉ ──► finish
                └─ reauthRequired → stop (run already closed)
any failure ─────────────────────────────► finish(status=error, errorCode)
```

### `GET /ingest/config`
`200 { windowStart, windowEnd, listPageSize: 20, detailsBatchSize: 10, firstSync }` — first sync looks back 400 days, later syncs 45 days (Moscow dates).

### `POST /ingest/list`
Request: `{ clientVersion, windowStart, windowEnd, sessionTokenPresent: boolean, items: [<Lenta OrderList item, verbatim>] }` (≤ 1000 items, body ≤ 1 MB).

Response: `200 { runId, reauthRequired, need: [<Lenta Id>], detailsBatchSize }` or `{ runId, reauthRequired: true, reason: "NO_SESSION_TOKEN" | "EMPTY_LIST_WITH_KNOWN_RECEIPTS", need: [] }`.

`need` = ids not stored yet, ids whose amount or time differs from the stored receipt, and ids that previously failed parsing. Invalid list items are recorded as parse failures (when the id is readable) and counted in the run.

### `POST /ingest/details`
Request: `{ runId, receipts: [{ listItem, details: <full details response, verbatim> }] }` — 1…10 pairs.

Response: `200 { runId, results: [{ id, result: "imported" | "unchanged" | "conflict" | "failed", code? }] }`. Errors: `400 invalid_batch_size`, `404 unknown_run` (other token or no such run), `409 run_finished`.

Idempotent: re-sending a stored receipt → `unchanged`; concurrent duplicates import once.

### `POST /ingest/finish`
Request: `{ runId?, status: "ok" | "error" | "reauth_required", errorCode?: /[A-Z0-9_]{1,40}/, message?, clientVersion? }`. Without `runId` a run is created and closed (failure before `list`). Updates `sync_state`.

Client error codes used by `lga-sync.js` 1.0.0: `LENTA_UNREACHABLE`, `LENTA_LOAD_TIMEOUT`, `LENTA_PAGE_ERROR`, `LENTA_HTTP_<n>`, `LENTA_DETAILS_HTTP_<n>`, `APP_HTTP_<n>`, `SCRIPT_ERROR`.

### Parse failure codes (`@lga/lenta-receipts`)
`SHAPE`, `ID`, `MONEY`, `QUANTITY`, `TIME`, `NEGATIVE` (refunds — not modelled yet), `EMPTY`, `SUM_MISMATCH` (Σ lines ≠ PaySum), `LIST_DETAIL_MISMATCH`, `FLAG`, `LIMIT`.

## 3. Owner API

| Method & path | Response |
|---|---|
| `GET /health` | `{ ok, version, db, schemaVersion, authConfigured, time }` (public) |
| `POST /auth/login`, `POST /auth/logout`, `GET /me` | ADR-022 |
| `GET /sync` | `{ connected, lastAttemptAt, lastSuccessAt, lastStatus, lastErrorCode, reauthRequired, consecutiveFailures, clientVersion, stale, staleAfterHours: 30, receipts, conflicts, parseFailures }` |
| `GET /spending?month=YYYY-MM` | `{ month, isCurrentMonth, totalKop, savingKop, receiptCount, byDay: [{ date, totalKop }], previous: { month, totalKop, receiptCount } }` — default: current Moscow month |
| `GET /months` | `{ months: [{ month, totalKop, receiptCount }] }` newest first |
| `GET /receipts?month=YYYY-MM` | `{ month, receipts: [{ id, purchasedAtUtc, localDate, localTime, storeTitle, storeAddress, paySumKop, savingKop, lineCount }] }` |
| `GET /receipts/:id` | `{ receipt: {…, sourceReceiptId, accountingMonth, loyaltyAppliedCenti, loyaltyPointsCenti}, lines: [{ lineNo, productId, name, isWeighted, quantityMilli, unitPriceKop, positionValueKop, imageUrl }] }` |
| `GET /ingest-tokens` | `{ tokens: [{ id, label, createdAt, lastUsedAt, revokedAt }] }` (never the token) |
| `POST /ingest-tokens` `{ label }` | `201 { id, label, createdAt, token, setupCode }` — shown once; `setupCode = "LGA1." + base64url({"u": origin, "t": token})`; max 5 active |
| `POST /ingest-tokens/:id/revoke` | `{ ok: true }` |

Monthly totals are `SUM(pay_sum_kop)` over receipts whose `accounting_month` (Moscow month of the purchase instant) matches; parse failures and conflicts never change totals.
