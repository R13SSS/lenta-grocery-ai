# Phase 06 — Global basket package optimization

## Implemented

`apps/worker/src/recipe-basket-optimizer.ts` provides deterministic package optimization and is now integrated into the existing weekly plan calculation in `apps/worker/src/recipes.ts` as a response-only `globalOptimization` preview.

### Lenta catalog semantics
- **Weighed goods:** calculated from exact required grams at per-kg price; no whole-pack approximation.
- **Packaged goods:** buy integer packs; parse g/kg, ml/l and piece quantities from package labels.
- **Shared ingredients:** ingredients with the same normalized existing recipe search query and compatible units are summed across planned recipes before optimization.
- **Mixed package sizes:** bounded search combines package sizes for the same ingredient. Fresh prices rank by total cost; ties use pack count, leftover, relevance and stable product IDs.
- **Leftover / waste awareness:** optimized lines report bought amount, required amount and excess; plans warn when packaging leaves excess, encouraging use across planned dishes. Same-key ingredients are aggregated first to reduce leftovers. Distinct keys are deliberately not auto-merged because near-synonyms or different varieties can be unsafe substitutions.
- **Price integrity:** preview only uses already-resolved products and existing observations. It does not search the catalog, add product observations, or fabricate costs. Invalid, future or stale prices cannot be used in priced mode.
- **Limits:** candidates, extra packs and search nodes are capped.

## Integration
- Existing `GET /api/v1/plan` response now includes `globalOptimization`.
- Existing recipe matching, `recipe_products`, `productOf`, store context and plan endpoint remain in place.
- Preview is not yet wired into `POST /api/v1/plan/to-basket`; that action continues to use the established basket calculation. This is intentionally staged so API preview correctness can be verified before changing checkout quantities.
- No second UI, endpoint, or database schema was introduced.

## Tests
- Standalone optimizer tests cover shared-key aggregation, mixed pack sizes, weighted goods, stale-price behavior and incompatible-unit fail-closed behavior.
- MVP plan route test now checks the global preview: summed chicken/rice demands and package leftover warnings.

## Next
- CI must pass before moving the optimizer preview from response-only to basket-write integration.
