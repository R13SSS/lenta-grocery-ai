# PROJECT_STATUS — Lenta Grocery AI

> AI continuation brief: [`docs/AI_HANDOFF.md`](./AI_HANDOFF.md) — current goal, constraints, implemented work, roadmap, session log. Read this first when continuing AI coding.

| Field | Value |
|---|---|
| Updated | 2026-11-26 (MSK) |
| Current phase | **Phase 03 — Foundation: deployed (https://lga-app.roflicht.workers.dev); owner login confirmed 2026-11-26** |
| Budget | 0 RUB — GitHub Free ($0 budgets, no payment method), Cloudflare Workers Free (no payment method) |

## Phases

| Phase | Status | Output |
|---|---|---|
| 01 Discovery (+01.1, 01.2) | Accepted v1.3 | `docs/discovery/` (branch `docs/phase-01-finalization`) |
| 02 Platform & integration spike | **GO** | `docs/phase02/` (branch `phase-02/platform-integration-spike`) |
| 03 Foundation | **Deployed; owner login confirmed** | branch `phase-03/foundation` |
| 04 Receipt ingestion (iPhone → Worker) | Next | — |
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

## Live resources

- Phase 02 test resources (free, to delete after acceptance): Workers `lga-phase02-probe`, `lga-phase02-pipeline`; D1 `lga-phase02-db`; Queue `lga-phase02-queue`.
- iPhone: Scriptable «LGA диагностика» + daily Shortcuts automation (session-lifetime log).
- Phase 03: Worker `lga-app` at https://lga-app.roflicht.workers.dev, D1 `lga-db`.

## Open items

1. Owner decision: merge `phase-03/foundation` into `main`; start Phase 04.
2. Lenta session lifetime (owner: ~1 month) — iPhone log.
3. Cron execution test; Queue consumer CPU ceiling on Free (Phase 04).
4. Merge policy: nothing is merged into `main` without owner approval.


## Feature branch update — 2026-12-01

- Phase 03 feature work continues in draft PR #5; it is not merged or deployed.
- Added a browser-extension read-only Lenta catalog search bridge (store picker, channel selector, paging, product price/discount display) using the public Integration API. Live API/browser validation and recipe-to-catalog basket wiring remain open.
- Product variant compatibility safeguards expanded to Unicode Russian names, frozen/canned/processed variants, and plant-milk alternatives; CI validation pending for latest feature branch head.


### 2026-12-01 — Catalog UI milestone
- Draft PR #5 now includes read-only live catalog search in the browser extension overlay (store search/selection, channel, pagination, product cards, price and discount display). API calls use the extension service worker with explicit host permissions and Lenta-origin message checks.
- Latest validation checkpoint: GitHub Actions run #661 pending; no passing status claimed. The web research/browser tool could not fetch the Integration API endpoint directly, so live response/browser verification remains outstanding.


### 2026-12-01 — Recipe-to-catalog flow and local basket milestone
- Recipe cards now include a `Собрать корзину по рецепту` action. It opens the catalog tab, preselects the recipe, and displays its ingredient lines; each line has a search action.
- Ingredient quantity parser handles explicit metric quantities (g/kg, ml/l, pieces) in prefix or suffix form. Unquantified or unsupported units stay marked as unknown and are not used for pack math.
- Catalog product package labels now have a conservative parser for simple sizes and explicit multipacks. Ambiguous labels are not auto-interpreted. The UI shows parsed pack size and, when possible, pre-fills pack count for the currently selected recipe ingredient.
- Added persistent local shopping basket: product cards can be added with editable pack counts, line prices and totals are calculated in kopecks, and items are removable/clearable. Basket rejects products from a different selected store to prevent mixing store-specific price snapshots.
- Basket is still a user-reviewed product selection, not fully automatic ingredient-to-product mapping. The API does not provide verified ingredient identity for each product, so users must choose products themselves; unsupported recipe lines require manual search and quantity handling.
- Unit parser tests and catalog package parser tests were added/updated. No CI or live browser/API test is claimed yet.


## 2026-12-06 — live catalog semantic guard integration
- The browser extension now uses the shared domain product-variant/substitute guard when ranking recipe ingredient search results.
- Explicitly incompatible forms are marked as not suitable and cannot be added from that result card; ambiguous title matches remain manual-review choices.
- Added tests for substitute and processing-form mismatch cases. CI/runtime execution is not yet confirmed.
- No merge, deployment, paid API, or paid infrastructure.


## Repository audit — 2026-12-06

### Corrected in this pass
- Vitest now includes `apps/extension/**/*.test.js`; previously the extension helper tests were not part of the CI unit-test command.
- Fixed extension test import paths exposed by enabling those tests.
- Catalog matching now resolves reviewed aliases through the canonical ingredient registry. Ambiguous names return manual review; unresolved lexical matches cannot receive the high-confidence label.
- Added common reversed-order cheese aliases and inflection-aware matching for short Russian food words.
- Fixed the Lenta catalog package parser for singular/plural Russian piece labels (`штука`, `штук`).
- Fixed plant-based beverage modifier recognition in both word orders and inflected forms.
- Declared the MV3 service-worker `importScripts` global for ESLint.
- Removed forbidden `Math.round` use from extension quantity/relevance helpers.
- Receipt scanner branch: relaxed session-header capture so it requires a session token plus one device identifier, rather than four overlapping header names simultaneously. This change is on the separate receipt-scanner branch and is not yet integrated into PR #5.

### Remaining product-level blockers (not honestly marked complete)
- The extension home feed still contains three embedded sample recipes. The full Lenta recipe crawler/parser and broad recipe catalogue are not present in this repository branch; therefore the demo does not yet deliver the intended thousands-of-recipes experience.
- Nutrient calculation has an import/calculation foundation but no populated, reviewed nutrient records. Nutritional suggestions must remain disabled/low-confidence until verified records and recipe-to-food mappings exist.
- Temporal intake analysis exists as a pure domain module; persistent meal-history capture and live UI integration are not complete.
- Receipt import is isolated in draft PR #6. It has not been browser-verified against a live authenticated Lenta session after the header-capture correction.
- Catalog API adapter and UI have unit-level coverage, but store selection, live availability/price freshness and product matching still need a real browser smoke test. Prices are snapshots, not purchase guarantees.
- AI provider is intentionally not connected. The deterministic local experience remains available; conversational AI cannot return model answers until a provider is supplied. No paid provider is configured.
- The extension bundle is generated during build and is not committed as a source file. Run `npm run build:extension-domain` before loading the unpacked extension manually; CI packages the generated bundle.
- No production deployment or real-store transaction has been tested. PR #5 and PR #6 remain drafts.

### Validation discipline
- The newly expanded CI run surfaced real defects in previously unexecuted extension tests. Those defects are being corrected rather than treating test inclusion itself as success.
- A green CI run is still required before this milestone is called validated.
