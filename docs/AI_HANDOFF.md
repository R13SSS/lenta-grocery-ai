# AI Development Handoff — Lenta Grocery AI

> Persistent working brief. Read with `docs/PROJECT_STATUS.md` and `docs/ARCHITECTURE.md` before continuing.

**Updated:** 2026-12-06  
**Repository:** https://github.com/R13SSS/lenta-grocery-ai  
**Main development line:** `phase-03/nutritional-recommendations` (PR #5, draft)  
**Receipt integration:** PR #7, draft, based on the main development line  
**Current work:** `feature/lenta-recipe-ingestion` (new draft-stage branch)

## Mission and constraints

Build a customer-aligned grocery and meal-planning layer for Lenta: personal needs and taste → suitable recipes and meal plans → complete, honest shopping basket → convenient purchase → receipt/history feedback. Never optimize basket value at the customer's expense.

Pre-sale operating budget is 0 RUB/month. No paid APIs, AI inference, hosting, VPS, domains, subscriptions, or paid dependencies without explicit approval. Keep the application functional without AI. Deterministic code owns quantities, product matching, availability, pricing, safety constraints, and totals. AI is optional language/personalization support and must never invent commerce data.

Do not merge to `main`, deploy, or change production without explicit authorization. Use scoped branches and PRs. Keep credentials and session tokens out of cloud storage and logs.

## Current GitHub state verified 2026-12-06

- Repository default branch is `main`; no work in this continuation is made to `main`.
- PR #5 is open, draft, mergeable, head `4827cbf1f1910575a2d0c7619781a63d4553734c`, base `phase-03/e2-feedback-scope-fix`.
- PR #7 is open, draft, and targets `phase-03/nutritional-recommendations`; it integrates the experimental local receipt-history scanner. Its latest stated CI is green (242 unit tests + 14 Worker/D1 tests), but authenticated browser verification against a live Lenta session is still outstanding.
- The extension currently contains three embedded sample recipes. The full parser/crawler and broad Lenta recipe corpus are not in the active branch. Do not claim thousands of recipes are available.
- The live catalog extension and recipe-specific basket are prototypes. Product selection is still user-confirmed; live store/browser smoke tests and real purchase transfer are not complete.
- Nutrient calculation has a foundation but no populated, reviewed nutrient dataset. Temporal meal-history persistence/UI and end-to-end nutrition suggestions are incomplete.
- AI provider is not configured. Local deterministic functionality remains; conversational model answers and own/external model switching are not implemented end-to-end.
- No production readiness or real-store transaction is established by CI.

## Implemented foundations

- Pure TypeScript recipe normalization, preference ranking, reviewed ingredient mapping, household profile and compatibility, optional nutrition shortlist, quantity scaling, basket draft, catalog matching and package optimization.
- Browser extension live catalog search bridge, package parsing and local basket prototype.
- Receipt scanner integration is isolated in PR #7; tokens are kept in page memory, receipt data is saved locally only after user confirmation, and live authenticated-session verification remains open.
- CI includes extension JavaScript tests; the latest PR #5 handoff evidence recorded 236 tests, while PR #7 reports 242 unit tests and 14 Worker/D1 tests.

## Current stage: recipe-source ingestion contract

Branch `feature/lenta-recipe-ingestion` adds a deterministic ingestion boundary for records produced by the existing/upstream Lenta parser. It deliberately does not replace or recreate that parser and does not claim to crawl Lenta pages.

Acceptance criteria:
1. Only HTTPS Lenta recipe URLs under `/recipes/` are accepted.
2. Required retrieval provenance is retained and validated.
3. Existing recipe normalization is reused; ingredient identity is never guessed.
4. Duplicate source IDs/URLs are handled deterministically; conflicts are rejected.
5. Incomplete and stale records are explicit and cannot be mistaken for verified complete data.
6. Unit tests cover the validation and deduplication contract.
7. CI must be checked on the actual branch head; no local test result is claimed unless run.

## Product rules to preserve

- Every recipe ingredient is included in a basket by default, including salt, sugar, spices, oil and sauces. The user may remove items; do not assume pantry stock.
- Never mark an incomplete basket complete. Distinguish exact, substitute, uncertain and unavailable matches.
- Prices and availability are store- and time-specific observations, not guarantees. Unknown/stale prices do not produce a misleading total.
- Hard restrictions override preferences. Unknown food composition is not proof of safety.
- Household servings come from explicit participants or user override, never age-based coefficients.
- Nutrition remains optional, non-medical and subordinate to taste/convenience.
- No credentials in plaintext, no secrets in logs, and no session token persistence outside the browser page memory.
- Keep catalog, pricing, identity, purchase history, storage and AI behind replaceable adapters.

## Next large stage

After the ingestion contract passes CI, connect the actual upstream parser/export through a replaceable batch adapter, audit source coverage and incomplete records, then import a verified corpus into local extension storage. Only after a real corpus is present should the feed be changed from sample content. Next validate receipt capture in an authenticated Lenta browser session and complete the recipe → ingredient mapping → store catalog → reviewed basket flow.

## Session log — 2026-12-06

- Re-inspected repository metadata, active branches, PR #5, and open PRs.
- Discovered PR #7 is newer than the previous handoff and already integrates the experimental receipt scanner; it is not live-session verified.
- Confirmed the active extension feed still embeds three sample recipes and no crawler/parser implementation exists in this branch.
- Added a parser-independent Lenta recipe ingestion contract on a scoped feature branch; CI outcome pending.
- No merge, deployment, paid service, or production modification performed.


## Recipe export adapter update — 2026-12-06

- Located the existing Library export `lenta-recipes-export.json`: 20 list pages scanned, 385 links discovered, 336 exported, 49 failed/incomplete (source export metadata, 2026-11-28).
- Inspected the actual schema and representative records. The export fields differ from the first ingestion contract (`ingredients`/`steps`/`source`/`fetchedAt` rather than `ingredientLines`/`instructionLines`/`sourceUrl`/`sourceRetrievedAt`).
- Added `ingestLentaRecipeExport` to adapt schemaVersion 1 safely, retain source text and parser provenance, reject malformed rows and source-ID/URL mismatches, and avoid inventing unknown quantities or times.
- Added tests based on the observed export shape. These are adapter tests, not a 336-record import or audit.
- Raw-byte materialization of the Library export was unavailable; no corpus was committed and the sample feed remains unchanged until the original JSON bytes can be imported and reviewed.
- CI must pass on the final PR head before the adapter is considered tested.
