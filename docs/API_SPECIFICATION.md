# API_SPECIFICATION — Lenta Grocery AI

| Field | Value |
|---|---|
| Version | v1 (Phase 04 + MVP) |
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
`200 { windowStart, windowEnd, listPageSize: 20, detailsBatchSize: 10, firstSync }` — looks back 400 days until one 400-day sync has finished with `status: ok` (`sync_state.full_sync_completed_at`), then 45 days (Moscow dates). A failed first sync therefore never leaves old receipts behind.

### `GET /ingest/summary` (home-screen widget)
`200 { month, totalKop, savingKop, receiptCount, lastPurchaseAtUtc, previousMonth, previousTotalKop, lastSuccessAt, lastStatus, reauthRequired, stale }` — current Moscow month aggregate and sync health only; the phone token can never read receipts or lines (ADR-024 amendment, 2026-11-26).

### `POST /ingest/list`
Request: `{ clientVersion, windowStart, windowEnd, sessionTokenPresent: boolean, items: [<Lenta OrderList item, verbatim>], clientContext?: "app"|"shortcuts"|"widget"|"other", diag?: string }` (≤ 1000 items, body ≤ 1 MB). `diag` ≤ 300 chars of `[A-Za-z0-9_.,:;=+- ]` — the script sends cookie **names** and the Lenta access-token expiry in minutes, never values; stored in `ingest_runs.diag` for troubleshooting.

Response: `200 { runId, reauthRequired, need: [<Lenta Id>], detailsBatchSize }` or `{ runId, reauthRequired: true, reason: "NO_SESSION_TOKEN" | "EMPTY_LIST_WITH_KNOWN_RECEIPTS", need: [] }`.

`need` = ids not stored yet, ids whose amount or time differs from the stored receipt, and ids that previously failed parsing. Invalid list items are recorded as parse failures (when the id is readable) and counted in the run. The server stores `requested = need.length` for completion checks.

### `POST /ingest/details`
Request: `{ runId, receipts: [{ listItem, details: <full details response, verbatim> }] }` — 1…10 pairs.

Response: `200 { runId, results: [{ id, result: "imported" | "unchanged" | "conflict" | "failed", code? }] }`. Errors: `400 invalid_batch_size`, `404 unknown_run` (other token or no such run), `409 run_finished`.

Idempotent: re-sending a stored receipt → `unchanged`; concurrent duplicates import once.

### `POST /ingest/finish`
Request: `{ runId?, status: "ok" | "error" | "reauth_required", errorCode?: /[A-Z0-9_]{1,40}/, message?, clientVersion? }`. Without `runId`, only `error`/`reauth_required` may create a run for failures before `list`; `status: "ok"` requires a server-created `runId`. Before accepting `ok`, the server verifies that every requested receipt has an `imported` or `unchanged` outcome and that the run has no parse failures or conflicts. Incomplete runs return `409 { error: "run_incomplete", requested, imported, unchanged, conflicts, failed, remaining }`; the client must not display success. Updates `sync_state` only after this check. A full-history sync is marked complete only after this server-side validation.

Client error codes used by `lga-sync.js` (1.3.1 retries transient Lenta detail failures including 408/425/429 and 5xx up to 3 attempts, refuses to submit a silently truncated list beyond the 1000-item API limit, updates itself from `/lga-sync.js` when a newer `VERSION` is published, and does not suppress the next widget sync after a timeout): `LENTA_UNREACHABLE`, `LENTA_LOAD_TIMEOUT`, `LENTA_PAGE_ERROR`, `LENTA_HTTP_<n>`, `LENTA_DETAILS_HTTP_<n>`, `APP_HTTP_<n>`, `SCRIPT_ERROR`.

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

## 4. Catalog and basket (owner session)

Source: Lenta Integration API (`integration.api.lenta.com`, selected store from `users.lenta_store_id`; default/test store ID 10 from migration 0006, channel `lo`, no auth). Catalog prices are **online-delivery estimates**, never receipt prices. Basket rows are scoped by `(user, store)`: switching stores shows that store's separate basket, and switching back restores the previous one.

| Method & path | Response |
|---|---|
| `GET /catalog/categories[?parentId=N]` | `{ categories: [{ id, name, imageUrl, hasChildren }] }` — top level without `parentId`; adult categories hidden |
| `GET /catalog/items?q=…|categoryId=N&offset=K` | `{ total, offset, pageSize: 24, items: [CatalogProduct] }`; `502 catalog_unavailable` / `504 catalog_timeout` when Lenta fails |
| `GET /catalog/items/:id` | `{ item }` + records a price observation |
| `GET /basket[?refresh=0]` | `{ items: [{ productId, name, imageUrl, isWeight, quantityMilli, unitPriceKop, unitRegularPriceKop, inStock, priceObservedAt, lineEstimateKop }], itemCount, totalEstimateKop, unpricedCount, pricesObservedSince, priceSource }` — only the selected store's basket and price observations — prices older than 6 h re-checked (≤ 15 per call); last known price kept if Lenta is down |
| `PUT /basket/items/:productId` `{ quantityMilli }` | basket view; 0 removes; pieces in multiples of 1000, weighed goods in 10 g steps (≤ 1000 kg); name, image and price always come from Lenta, never from the client |
| `POST /basket/clear` | empty basket view |

`CatalogProduct`: `{ id, name, imageUrl (250 px), imageLargeUrl (500 px), isWeight, packageLabel, grossGrams, unitPriceKop (per piece, or per kg for weighed goods = Lenta "cost"), unitRegularPriceKop, packPriceKop (Lenta "price"), discountPercent, isPromo, isLoyaltyPrice, inStock, categoryId }`.

Line estimate = `mulMilliHalfUp(unitPriceKop, quantityMilli)` = (price × qty + 500) div 1000 — integer arithmetic. Receipt lines without an image get one from the catalog (cached in `products`).

Monthly totals are `SUM(pay_sum_kop)` over receipts whose `accounting_month` (Moscow month of the purchase instant) matches; parse failures and conflicts never change totals.

## 5. Budget and preferences (owner session, MVP 2026-11-26)

| Method & path | Response |
|---|---|
| `GET /budget[?month=YYYY-MM]` | `BudgetView` (below) |
| `PUT /budget` `{ scope: 'default'\|'YYYY-MM', amountKop: integer\|null }` | `BudgetView`; `null` removes the budget for that scope; a month value overrides `default` |
| `GET /preferences` · `PUT /preferences` `{ foodNotes? ≤ 500, servings? 1..12, presentationMode?: boolean }` (partial) | `{ foodNotes, servings, presentationMode }` — presentation mode hides technical notes in the UI |

`BudgetView`: `{ month, isCurrentMonth, budgetKop, budgetSource: 'month'|'default'|null, spentKop, remainingKop, daysInMonth, daysElapsed, forecastKop, forecastOverKop, dailyAllowanceKop, basketEstimateKop }`.
Deterministic rules (integers, half-up): `forecast = spent × daysInMonth / daysElapsed` for the current month (today counts as elapsed), `= spent` for past months; `dailyAllowance = remaining div daysLeft` (today counts as still spendable); `basketEstimate` = same rule as the basket. No AI involved.

## 6. AI recipes, plan (owner session, MVP 2026-11-26)

Model: Cloudflare Workers AI free allocation (binding `AI`, default `@cf/meta/llama-3.3-70b-instruct-fp8-fast` with JSON Mode (`response_format: json_schema`), fallback `@cf/meta/llama-4-scout-17b-16e-instruct`; gemma-4-26b and glm-4.7-flash returned no usable JSON in a production check (~80 s each); `AI_MODEL` var overrides). The model receives preferences, liked/disliked titles and the first words of frequently bought product names — **never prices, receipts or personal data** — and returns only recipe text. Every reply is validated strictly (`validateRecipe`); invalid recipes are dropped.

| Method & path | Response |
|---|---|
| `GET /recipes/feed` | `{ recipes: [RecipeCard], aiCallsToday, aiDailyLimit: 9, aiConfigured }` — undecided recipes |
| `POST /recipes/generate` | `{ generated, rejected, rejectReasons, ...feed }` — dishes are chosen by the app from `dishes.ts` (real classic dishes, promo-driven main, no recent/disliked), one model call per dish in parallel, answers that are not the requested dish dropped; `429 ai_daily_limit`, `409 feed_full` (≥ 9 undecided), `502 ai_failed` (primary + fallback produced nothing valid), `503 ai_not_configured` |
| `GET /recipes?status=liked\|disliked` | `{ recipes: [RecipeCard] }` |
| `GET /recipes/:id/image?v=2` | Dish photo (`image/jpeg`/`png`/`webp` by magic bytes), `Cache-Control: private, max-age=31536000, immutable`, `X-Image-Model`; generated on first request with `@cf/black-forest-labs/flux-2-klein-4b` (multipart, 1024×768, ≈ 104 Neurons; fallback `flux-1-schnell`, which rejects `seed`), cap 10/day; the English dish description is written by the text model first if missing; also pre-generated in the background after `generate`. `v` = style version (old photos regenerated once). `404 { error: 'no_image', reason }` → UI shows the Lenta product photo |
| `GET /recipes/:id` | `{ recipe: RecipeCard + steps, ingredients: [Line], totalEstimateKop, pendingCount, priceSource }` — resolves ≤ 12 unmatched ingredients per request against the catalog |
| `PUT /recipes/:id` `{ status?: 'liked'\|'disliked'\|'new', rating?: 1..5\|null, inPlan?: boolean }` | `{ recipe }`; planning or rating implies `liked`; `disliked` removes from the plan |
| `POST /recipes/:id/to-basket` | `{ added, pendingCount, totalEstimateKop }` |
| `POST /recipes/:id/ingredients/:idx/to-basket` | `{ added: 1, product, quantityMilli, lineEstimateKop }` — one ingredient on request (used for «обычно есть дома» staples): matched in the Lenta catalog on demand, one pack or the needed amount, `MAX` semantics; `404 product_not_found`, `502 catalog_unavailable`. Staples stay out of the recipe total, the recipe «Добавить в корзину» and the plan list |
| `POST /recipes/feed/reset` | `{ removed, ...feed }` — deletes undecided recipes (not liked, rated or planned) |
| `GET /recipes/:id/ingredients/:idx/alternatives` | `{ ingredient, options: [{ productId, name, imageUrl, isWeight, quantityMilli, lineEstimateKop, lineSavingsKop, discountPercent, isOwnBrand, isCurrent }] }` — in-stock search hits sharing a stem, cheapest first (≤ 10) |
| `PUT /recipes/:id/ingredients/:idx` `{ productId }` | recipe detail; the product is re-read from the Lenta catalog (`409 product_unavailable` when missing or out of stock) |
| `GET /promos` | `{ promos: [{ productId, name, shortName, discountPercent, categoryId }], minDiscountPercent: 20 }` — snapshot ≤ 12 h (categories 136, 144, 3, 183, 25, 2; ready meals and sweets excluded) |
| `GET /insights` | `{ since, recipesGenerated, swipes, likes, likeRatePercent, likedRecipes, recipesAddedToBasket, recipeToBasketPercent, basketActions, itemsAddedFromRecipes, amountAddedFromRecipesKop, averageRecipeBasketKop, ownBrandSharePercent, promoSharePercent, customerSavingsKop, extraItems, substitutions, note }` — from the `events` log of real actions only |
| `GET /plan` | `{ recipes, items: [{ ...product, quantityMilli, lineEstimateKop, forRecipes, ingredientNames }], totalEstimateKop, pendingCount, atHome }` |
| `POST /plan/to-basket` | `{ added, pendingCount, totalEstimateKop }` |

Recipe detail and plan also return `savingsKop`, `ownBrandCount`, `promoCount`; product objects carry `isOwnBrand` and `discountPercent`; lines carry `lineSavingsKop` = (regular − current) × quantity, integer kopecks. Matching: relevance (shared word stems) first, then own brand (ЛЕНТА / ЛЕНТА FRESH / 365 ДНЕЙ), then deeper discount.

`RecipeCard`: `{ id, createdAt, title, summary, timeMinutes, servings, difficulty, kcalPerServing, tags, status, inPlan, rating, ingredientNames, photoUrl, hasPhoto, coverImageUrl (photo of the first matched Lenta product — fallback), model }`.
`Line`: ingredient `{ name, amount, unit, searchQuery, optional }` + `{ idx, atHome, matchState: 'matched'|'not_found'|'pending'|'not_needed', product, quantityMilli, lineEstimateKop, inBasketPlan }`.

Deterministic product rules: staples (соль, перец, вода, сахар, растительное масло, специи, лавровый лист) and «по вкусу» are "usually at home" and never bought; optional ingredients are shown but not added to the basket. Matching = first in-stock Lenta search hit sharing the most word stems with the query. Quantity: weighed goods in grams rounded up to 10 g (min 100 g; «шт» ≈ 200 g); piece goods in whole packs rounded up from the package label (`900г`, `200мл`, `10шт`). The plan sums the same product across recipes in g/ml/pcs **before** rounding to packs. Basket writes use `MAX(existing, needed)` so repeating the action never doubles quantities.
