# PROJECT_STATUS — Lenta Grocery AI

| Field | Value |
|---|---|
| Updated | 2026-11-26 (MSK) |
| Current phase | **Phase 03 — Foundation: code complete and tested; first deploy waits for 3 owner secrets** |
| Budget | 0 RUB — GitHub Free ($0 budgets, no payment method), Cloudflare Workers Free (no payment method) |

## Phases

| Phase | Status | Output |
|---|---|---|
| 01 Discovery (+01.1, 01.2) | Accepted v1.3 | `docs/discovery/` (branch `docs/phase-01-finalization`) |
| 02 Platform & integration spike | **GO** | `docs/phase02/` (branch `phase-02/platform-integration-spike`) |
| 03 Foundation | **Implemented; deploy pending owner secrets** | branch `phase-03/foundation` |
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
| `money`, `lenta-time` packages with required tests | Done — 76 unit tests incl. property tests; 13 Worker/D1 tests |
| D1 STRICT migrations + migration tests on local D1 | Done |
| Owner auth | Done (ADR-022: password verifier + session cookie; passkeys deferred to Phase 08) |
| `infra-crypto` with key versions | Reduced scope (ADR-021: no Lenta credentials in the cloud) — tokens/hashes/verifier only |
| CI (typecheck, tests, secret scan, bundle size) | Workflow ready; first run on push |
| Deploy to Cloudflare Free from CI; owner can log in | **Pending owner action**: secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `LGA_OWNER_PASSWORD` (docs/DEPLOYMENT_GUIDE.md §2) |
| No payment method on either account | Verified 2026-11-26 |

## Live resources

- Phase 02 test resources (free, to delete after acceptance): Workers `lga-phase02-probe`, `lga-phase02-pipeline`; D1 `lga-phase02-db`; Queue `lga-phase02-queue`.
- iPhone: Scriptable «LGA диагностика» + daily Shortcuts automation (session-lifetime log).
- Phase 03 (after secrets): Worker `lga-app`, D1 `lga-db`.

## Open items

1. Owner secrets for the first deploy.
2. Lenta session lifetime (owner: ~1 month) — iPhone log.
3. Cron execution test; Queue consumer CPU ceiling on Free (Phase 04).
4. Merge policy: nothing is merged into `main` without owner approval.
