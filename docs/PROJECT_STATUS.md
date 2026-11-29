# PROJECT_STATUS — Lenta Grocery AI

| Field | Value |
|---|---|
| Updated | 2026-11-29 (MSK) |
| Current phase | **Phase 04 — Receipt ingestion: implemented on `phase-04/receipt-ingestion`, deployed; waiting for the owner's iPhone setup and the first real sync** |
| Budget | 0 RUB — GitHub Free ($0 budgets, no payment method), Cloudflare Workers Free (no payment method) |

## Current engineering snapshot — 2026-11-29

- Active isolated branch: `phase-04/fix-ingredient-normalizer-ci` (current head is recorded in GitHub); `main` remains unchanged and no deployment was performed during this work.
- D1 schema is version 13. Basket rows are now keyed by user, product, and store; recipe-product matches carry the store against which they were resolved.
- Receipt sync completion is server-verified: `status: ok` requires a real run, every requested receipt must have an `imported` or `unchanged` outcome, and parse failures/conflicts prevent success and full-history completion.
- CI passed on the code commit that added the completion guard and conflict tests: lint, typecheck, unit tests, Worker/local-D1 tests, bundle check, forbidden-pattern check, and secret scan. Subsequent commits in this session only updated documentation.
- Known gap: the data model supports store-scoped baskets, but a user-facing store-selection flow is not yet confirmed as implemented. API fallback remains store ID 10; do not treat that fallback as a completed store picker.

## Phases

| Phase | Status | Output |
|---|---|---|
| 01 Discovery (+01.1, 01.2) | Accepted v1.3 | `docs/discovery/` (branch `docs/phase-01-finalization`) |
| 02 Platform & integration spike | **GO** | `docs/phase02/` (branch `phase-02/platform-integration-spike`) |
| 03 Foundation | **Accepted** (owner login 2026-11-26); merged into `main` (fast-forward a79cbc9, owner approval) | `main` |
| 04 Receipt ingestion (iPhone → Worker) | **In progress** — code, tests, UI, iPhone script done; acceptance run pending | branch `phase-04/receipt-ingestion` |
| 05 Expenses, budgets, widget | Planned | — |
| 06 Catalog, prices, lists, pantry | Planned | — |
| 07 AI recipes | Planned | — |
| 08 Hardening & release | Planned | — |

## Phase 03 acceptance

| Criterion (IMPLEMENTATION_ROADMAP) | Status |
|---|---|
| Monorepo, TypeScript strict, lint bans | Done |
| Design foundation (DESIGN_SYSTEM.md + reference mockup) | Done — tokens, app shell, 4-tab navigation, Home per mockup, honest empty states; deviations in DESIGN_IMPLEMENTATION.md |
| `money`, `lenta-time` packages with required tests | Done — 76 unit tests incl. property tests; 14 Worker/D1 tests |
| D1 STRICT migrations + migration tests on local D1 | Done |
| Owner auth | Done (ADR-022: password verifier + session cookie; passkeys deferred to Phase 08) |
| `infra-crypto` with key versions | Reduced scope (ADR-021: no Lenta credentials in the cloud) — tokens/hashes/verifier only |
| CI (typecheck, tests, secret scan, bundle size) | Done — green (run #5) |
| Deploy to Cloudflare Free from CI; owner can log in | Done 2026-11-26 — CI deploy + smoke (health, static UI security headers); `/api/v1/health` ok, schema 2, auth configured. Token `lga-ci-deploy` (Workers Scripts Edit, D1 Edit, Account Settings Read; one account). First deploy found UI served without security headers (assets bypass Worker) → fixed via `_headers` + sync test (83a0e88). Owner login confirmed by owner 2026-11-26 |
| No payment method on either account | Verified 2026-11-26 (Cloudflare after deploy: Workers Free, no payment method) |

## Phase 04 progress

| Item | Status |
|---|---|
| Lenta payload shapes captured (owner consent) | Done — `docs/phase04/LENTA_PAYLOAD_SHAPES.md`; found and fixed the `DeliveryDate` semantics (UTC date) |
| `@lga/lenta-receipts` parser + synthetic fixtures | Done — 22 tests |
| D1 schema v3 (receipts, lines, conflicts, failures, tokens, runs, sync state) | Done |
| Ingest API (ADR-024) + owner read API | Done — `docs/API_SPECIFICATION.md`; 16 integration tests (idempotency, conflicts, failures, R36, limits) |
| UI: spending on Home, Finance month view, receipt screen, iPhone connection | Done |
| iPhone script `lga-sync.js` | 1.0.0 first real sync 2026-11-26 06:46 MSK: **29/32 receipts imported**, 0 duplicates, 0 parse failures; Lenta HTTP 500 on 4 details (3 then outside the 45-day window). From 07:19 MSK every run: `NO_SESSION_TOKEN` (cookie `Utk_SessionToken` missing on the phone). **1.1.0** (deployed): details retry, 400-day backfill until a clean full sync, diagnostics (context + cookie names), self-update. Owner must paste 1.1.0 once and log in to Lenta again |
| Lenta session findings (Chrome, owner consent) | `Utk_SessionToken` is the authenticated session key (JS cookie, 360 days); `sessionGet` without it returns only a guest session → no SMS-free recovery; Passport access token TTL 1 h, refreshed server-side on HTML requests. Why the phone loses the cookie: most likely iOS data protection — the owner did not unlock the phone after 07:19, and WebView cookies are unreadable while the device is locked; to be confirmed by 1.1.0+ diagnostics |
| Catalog, basket, product images (owner request 2026-11-26, Phase 06 scope pulled forward) | Done — Lenta Integration API proxy (store 46, channel lo), category tiles/chips/product grid styled after Lenta on Yandex Eda, search, basket with deterministic estimate and dated price history, images in basket and receipt lines; 12 new tests |
| Prices fix (owner report: 194.99 vs 114.99 ₽ bananas) | Done — store 46 was a delivery hub; owner's hypermarket ТК10 = Integration API store 10 (migration 0006). Store 10 + channel lo matched lenta.com for 23/24 products; card-only limited promos ("С Картой №1, до 5 кг") are not in the public API |
| Whole-app restyle to Lenta visual language (owner decision 2026-11-26) | Done — see DESIGN_IMPLEMENTATION.md |
| Home-screen widget (owner request 2026-11-26) | Done — `lga-sync.js` 1.2.0 + `GET /ingest/summary`; the widget syncs when iOS refreshes it (phone unlocked) and shows month spending and sync status |
| Acceptance: 14 days with PC off, 0 duplicates, re-auth exercised once, delay distribution | Pending (starts after the first real sync) |

## MVP for demonstration (owner request 2026-11-26)

| Item | Status |
|---|---|
| Monthly budget: limit (every month or one month), remaining, linear forecast, daily allowance, basket vs budget on Home/Finance/Basket | Done — `GET/PUT /budget`, migration 0007 |
| Food preferences (notes, servings) in Profile | Done |
| AI recipes with swipe (Workers AI free allocation, llama-3.3-70b-fast with JSON Mode → llama-4-scout fallback; 9 actual text-model invocations/day (including fallback), 10 image generations/day, strict validation) | Done — verified on production 2026-11-26: 3 valid recipes per call, ~30–50 s, ~220 Neurons per call; ingredients matched to real Lenta products and prices |
| Recipe card: ingredients matched to Lenta products with photos, package quantities, deterministic cost, «Добавить продукты в корзину», rating, saved list | Done |
| Weekly plan → merged shopping list (same product summed before rounding to packs), plan vs budget, «Всё в корзину» | Done |
| AI dish photos (owner request 2026-11-26: «бесплатный генератор, типа Qwen») | Done — Qwen-Image is not offered on Workers AI; using flux-1-schnell on the same free allocation (no new account or key). Recipe page redesign: photo hero, meta chips, price block with per-serving cost, two columns on desktop, numbered steps, sticky «В корзину» on mobile; Tinder-style photo cards. Verified on production: 1024² JPEG ≈ 0.6 MB in ≈ 2.3 s; first attempt failed because the model rejects `seed` (fixed, reason now returned in the 404 body). Follow-up: smaller images (D1 growth ≤ 45 × 0.8 MB/day worst case) |
| Dish photos v2 (owner feedback 2026-11-26: «не похоже на настоящую еду, не совпадает с описанием») | Done — cause: earlier recipes had no English description, so the image model drew a generic stew from a Russian title it cannot read. Now: FLUX.2 [klein] 4B (1024×768, ≈ 104 Neurons), flux-1-schnell fallback; missing English descriptions are written by the text model before drawing; realistic home-cooked prompt; style version 2 (migration 0009) regenerates old photos once; daily cap 30. Verified on production: fried eggs with sausage and peppers, chopped vegetable salad with cheese — matching the recipes |
| Demo for the Lenta pitch (owner plan 2026-11-26: sell the technology with integration rights, starting with a paid pilot) | Done — presentation mode (hides sync warnings and AI limits); feed pre-fills itself (auto start, prefetch at ≤ 3 cards) and «Обновить подборку»; promo snapshot (≥ 20% discounts in ingredient categories, ready meals excluded) passed to the model as a light hint (6 rotating names, no prices); matching prefers Lenta own brands (ЛЕНТА, ЛЕНТА FRESH, 365 ДНЕЙ) then deeper discounts among equally relevant hits; badges −N% / «Марка Ленты», savings per recipe and plan; substitutions (alternatives cheapest first); event log + «Эффект для Ленты» (recipe→basket conversion, average recipe basket, own-brand and promo share, customer savings — real actions only, labelled as one demo account); «Передать в Ленту» (SKU list); PWA manifest and icons; placeholder cooking steps rejected. Verified on production: promos (e.g. «Фарш свиной −50%», «Шея свиная −40%»), badges, replace dialog, insights. Note: the 30/day image cap was used up by testing on 2026-11-26 — new photos resume after 03:00 MSK; product photos are shown meanwhile |
| Realistic recipes (owner feedback 2026-11-26: «суп в аэрогриле», «рецепты с сайта или реалистичнее») | Done in code — the AI no longer invents dishes: `dishes.ts` holds ~80 well-known home dishes (soups, mains, salads, breakfasts, sides) with promo keywords and an air-fryer flag; each batch = a main built around a current promotion when possible + a soup or salad + a breakfast/side, never recent or disliked dishes; the model writes only the traditional recipe for each named dish (one parallel call per dish — three detailed recipes in one answer exceeded the token limit) and answers that are a different dish are dropped. Air fryer used only for dishes that are cooked in it. Recipes are not copied from third-party sites (copyright and site terms); in a pilot Lenta's own recipe base (Lenta Magazine) can be the source. Production verification of the per-dish generation pending: today's AI cap (15 batches) was used up by testing; resets 03:00 MSK. Promo chips wrap instead of being cut |
| Tests | 68 worker tests |

## Live resources

- Phase 02 test resources: **deleted 2026-11-26** (owner approval) — Workers `lga-phase02-probe`, `lga-phase02-pipeline`, D1 `lga-phase02-db`, Queue `lga-phase02-queue`.
- iPhone: Scriptable «LGA диагностика» + daily Shortcuts automation (session-lifetime log).
- Phase 03: Worker `lga-app` at https://lga-app.roflicht.workers.dev, D1 `lga-db`.

## Open items

1. Owner: install Scriptable script, connect with the setup code, log in to Lenta once, add the daily automation.
2. Lenta session lifetime (owner: ~1 month) — iPhone log.
3. Cron/Queue tests no longer needed (ADR-024).
4. Merge policy: nothing is merged into `main` without owner approval.

## Recipe source decision (2026-11-28)

Official Lenta recipes catalog (~5.2k public listings) is the preferred source for recipe discovery/content, replacing the plan to build a competing recipe collection. See `docs/RECIPE_SOURCE_LENTA.md`. Full recipe/text/photo import is blocked pending API/terms/licensing verification; the safe initial integration is source-linked recipe index/preview only where permitted. Personalized ranking, promo-product matching, prices and quantities remain deterministic and do not require AI.

## Model-free meal intent parser (2026-11-28)

- Added `apps/worker/src/meal-intent.ts` as a first step toward a useful AI experience: parses Russian free-text requests into budget (kopecks), days, servings, maximum cooking time, clear ingredient exclusions, and broad intent hints.
- It makes no model calls; the original phrase is retained and unknown language is not converted into invented constraints.
- Unit tests are added in `apps/worker/test/meal-intent.test.ts`. **Not yet run** in a local environment; parser is not yet wired to recipe selection or UI. This is a foundation, not a finished user-facing feature.

## Parser review follow-up (2026-11-28)

- Corrected malformed matcher syntax in the variety hint; the parser file was manually re-read after repair.
- The first-pass parser remains isolated from recipe generation and UI. Do not expose it as a complete planner until constraint mapping, official recipe sourcing, shared-ingredient basket optimization, and budget validation are implemented.
- Remote GitHub edits cannot substitute for local typecheck/test/browser QA. Parser tests remain unexecuted.

## Meal intent API foundation (2026-11-28)

- Added authenticated `POST /api/v1/meal-intent/parse`, accepting JSON `{ text }` up to 600 characters and returning the deterministic parser result.
- Added worker-level tests for authentication, parsed budget/day/servings/time/exclusion/hint values, and invalid input length. These are authored but not executed.
- Endpoint is internal groundwork; no UI exposes it and it does not create meal plans yet.

## Meal-intent parser CI validation (2026-11-28)

- Corrected parser matching for the `min-waste` phrase (`чтобы продукты не оставались`).
- Budget conversion uses integer-only ruble/kopeck arithmetic; no `Math.round` or float money calculation.
- GitHub Actions validated the current parser and endpoint commit: forbidden-pattern check, lint, typecheck, unit tests, Worker tests (including local D1), and bundle build/size all passed.
- Branch deployment was disabled in `.github/workflows/ci.yml` for `phase-04/receipt-ingestion`; deployment remains limited to pushes on `main` and requires existing Cloudflare secrets. No deployment was performed.


## Deterministic recipe planning (in progress — 2026-11-28)

- `apps/worker/src/meal-planner.ts`: source-agnostic deterministic planner. Hard filters (time, exclusions, approved provenance, verified instructions), preference ranking, optional budget-aware ranking, integer-kopeck totals, incomplete-cost warnings, duplicate ID handling.
- `apps/worker/test/meal-planner.test.ts`: planner unit tests.
- `apps/worker/src/recipe-source-adapter.ts`: conservative schema.org Recipe JSON-LD extraction into review drafts. It preserves raw ingredient/instruction strings and can extract title, duration, servings, category, image, and tags. It deliberately does not normalize ingredient amounts, calculate cost, or mark content approved.
- `apps/worker/test/recipe-source-adapter.test.ts`: adapter test coverage.
- Recipe source integration remains blocked on a permitted source/data pathway and review of ingredient quantities/units. The official Lenta recipe catalog is a discovery/link source only until reuse permissions or an explicit API/permissioned export is confirmed.
- CI for recent code commits is currently queued behind an earlier workflow run whose secret-scan job is still marked in progress; the older successful CI run is for the prior commit and does not validate these new files. Do not treat recent commits as green until a fresh CI run finishes.


## Large correctness batch (2026-11-28)

- Shared recipe-plan basket no longer drops a product when one matching ingredient has an unknown quantity; the line remains visible and is excluded from automatic basket insertion and price estimates.
- Incompatible units, unknown piece weights, fractional demand and quantities requiring more than 20 packs now fail closed rather than silently underbuying or fabricating a price.
- Optional ingredients are not auto-matched or counted as required basket demand; users can still explicitly choose them.
- Recipe and plan responses report estimate coverage, unpriced counts, missing catalog matches and unknown quantities. UI no longer presents partial totals as complete or compares partial estimates to the monthly budget.
- AI usage accounting now counts actual text-model invocations, including fallback calls, with atomic daily reservations. Current app caps: 9 text calls and 10 image generations per UTC day. See docs/AI_USAGE_BUDGET.md.
- Provider assessment: GigaChat individual freemium is not suitable for a commercial Lenta pilot; Qwen's new-account free quota expires and may switch to pay-as-you-go unless a separate Free Quota Only setting is enabled; Yandex Cloud free tier starts billing after its allowance. Workers AI Free remains enabled for now, with no paid fallback. See docs/AI_PROVIDER_ASSESSMENT.md.
- Latest CI: run #122 on commit 564bdacec79ac4c5c3081b001c027d2f25831d7b passed lint, typecheck, unit tests, Worker/D1 tests, bundle check and secret scan. No deployment or merge performed.
