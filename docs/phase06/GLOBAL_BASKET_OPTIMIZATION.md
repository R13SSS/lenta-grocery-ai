# Phase 06 — Global basket package optimization

## Implemented

`apps/worker/src/recipe-basket-optimizer.ts` implements deterministic optimization of recipe-plan demand and is integrated into the existing weekly plan calculation and basket-add action.

### Catalog-aware rules
- **Weighed goods:** demand is calculated in exact grams at per-kilogram price. Basket quantity uses the established thousandths-of-kilogram representation (1 gram maps to 1 basket quantity unit).
- **Packaged goods:** buy integer packs; package labels are parsed for g/kg, ml/l and pieces. Basket quantity is packs × 1000.
- **Shared ingredients:** demands with the same normalized recipe search query and compatible units are summed across planned recipes before optimizing.
- **Mixed packages:** bounded search combines candidate pack sizes. With fresh prices it ranks by total cost, then pack count, leftover, relevance and stable IDs.
- **Waste awareness:** preview returns required/bought/excess amounts and warnings where package purchases leave excess. Repeated same-key demand is aggregated first to reduce waste. Distinct search keys are not merged automatically to avoid conflating varieties or ingredients.
- **Price integrity:** optimizer uses only resolved SKU candidates and existing observations. It does not initiate catalog search or create price observations. Stale, future or invalid timestamps are not trusted for cost comparisons; no cost is fabricated. A candidate with a missing, invalid or negative catalog unit price is excluded instead of being assigned a synthetic `0` price. If regular price is missing, savings are not inferred.
- **Limits:** capped candidate count, extra packs and search nodes.

## Integration
- Existing `GET /api/v1/plan` response now includes `globalOptimization`.
- Existing `POST /api/v1/plan/to-basket` prefers optimized lines. Weighted lines use exact grams; packaged lines use pack count. Duplicate SKU quantities are combined before the existing basket MAX-upsert.
- Ingredients that cannot be safely optimized fall back to the existing plan quantity. This keeps prior behavior for unknown quantities/unsupported units.
- The optimizer considers only SKU candidates already mapped in the plan; it does not yet search the full catalog for alternative SKUs/package sizes. No new UI, endpoint, or database schema was created.

## Tests
- Standalone tests cover shared-key aggregation, mixed pack sizes, weighted goods, stale-price behavior and unit conflicts.
- Worker MVP test checks global plan aggregation/leftovers and basket-write quantities for shared chicken, rice and cream demands.

## Remaining limitation
The next broader optimization should expand candidate selection using bounded existing catalog alternatives, then account for cross-key leftover reuse only when equivalence is explicitly safe. This should not introduce synthetic products or catalog-history writes during previews.
