# Phase 06 — Global catalog candidate expansion (next iteration)

## Status
Planning/audit only. The previous global basket optimizer currently consumes mapped SKUs and existing observations. This iteration must expand the candidate pool using the existing Lenta catalog client, not introduce another catalog integration.

## Goal
Improve the global basket optimizer's ability to select package sizes and SKUs across the recipes in the active plan, including alternatives not currently mapped to recipe ingredients—while retaining deterministic validation and safe price semantics.

## Reuse first
- `fetchItems` and the existing Lenta Integration API adapter in `lenta-catalog.ts`.
- `productNameRelevance`, `ingredientAttributesCompatible`, non-food context guards and existing `pickProduct` logic in `recipes.ts`.
- `optimizeRecipeBasket` in `recipe-basket-optimizer.ts`.
- Existing `globalOptimization` response and `POST /api/v1/plan/to-basket` integration.
- Existing Worker subrequest-budget and AI zero-cost/free-tier protections.

## Proposed bounded design
1. Keep the existing mapped product as a fallback candidate for each demand.
2. Expand at most a small fixed number of distinct ingredient search keys per `GET /api/v1/plan` (initial conservative cap: 4; configurable constant, never user-controlled). Each request uses a small result limit (8).
3. Deduplicate identical normalized query keys before network calls; use `Promise.allSettled` so one catalog failure does not fail the plan.
4. Only include in-stock products that pass the existing ingredient relevance and modifier checks. Never rely on catalog search text alone.
5. For live catalog results, use their live price for this request only with an explicit request-time timestamp; do not write product or price-observation rows during preview.
6. Merge candidates by product ID per ingredient key; deduplicate candidates and retain deterministic ordering. Preserve mapped candidates if expansion fails.
7. Do not equate separate canonical ingredient keys (e.g. varieties, cuts, branded variants) and do not reuse leftovers across keys unless a safe equivalence rule already exists.
8. Keep the current global optimizer's node/candidate/extra-pack caps. Catalog candidate expansion must have its own strict cap to protect Worker Free request limits.
9. If a candidate search fails, is truncated, or has no compatible products, fall back to mapped SKU and report diagnostic status. Never fabricate cost or imply complete catalog coverage.
10. Basket write must continue using the deterministic optimizer result and existing MAX-upsert semantics; validate/re-read selected product IDs before persistence if the current write path doesn't already do so.

## Acceptance tests
- Candidate search is deduplicated by normalized query.
- Total candidate catalog calls are capped, including when plan contains many recipes/ingredients.
- Live expanded candidates can win when they lower a verified basket cost or reduce pack/excess under the existing tie-break rules.
- Stale/missing/future prices cannot be used for cost comparison.
- A failed search leaves mapped candidate optimization available.
- Non-food, out-of-stock, modifier-incompatible, and irrelevant lexical candidates are rejected.
- Expansion previews do not write products, price observations, or recipe SKU mappings.
- Existing optimizer and plan-to-basket regressions remain green.
- Diagnostics accurately indicate searched keys, failures, and whether expansion cap was reached.

## Risk / request budget
The plan endpoint already resolves pending ingredient mappings and refreshes stale prices. Candidate expansion must be budgeted in addition to those existing calls. Start with a conservative cap and verify actual upstream subrequest usage in CI/integration fixtures before increasing it. Do not silently raise Worker Free limits or add paid services.
