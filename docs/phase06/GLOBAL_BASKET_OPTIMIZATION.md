# Phase 06 — Global basket package optimization

## Implemented as a standalone deterministic module

`apps/worker/src/recipe-basket-optimizer.ts` adds a reusable basket-level optimizer. It is intentionally not wired to the existing UI/API yet; the module needs CI verification and a follow-up integration design first.

### Semantics adapted to Lenta's catalog
- **Weighed products:** only grams are accepted; `unitPriceKop` is per kg and the estimate is calculated for the exact required gram amount. Typical pack weight is not charged as a full package.
- **Packaged goods:** piece price is charged per full pack; package sizes are parsed from the catalog label (g/kg, ml/l, pieces), with existing gross grams as fallback for grams.
- **Shared ingredients:** demands with the same caller-provided canonical key and compatible units are summed before optimization. Keys are not guessed in this module; the existing normalizer should supply them.
- **Mixed package sizes:** bounded search can combine several package sizes for the same ingredient. It ranks by cost when fresh prices exist, then pack count, excess, relevance and stable IDs. Without fresh prices it never invents cost.
- **Safety:** future/invalid/stale price timestamps are excluded from priced mode; unit conflicts are surfaced; candidate, pack and node limits are capped.
- **Excess:** plans expose purchased amount, excess and an explicit warning when package buying leaves excess.

## Tests added

`apps/worker/test/recipe-basket-optimizer.test.ts` covers:
1. shared ingredient aggregation across recipes;
2. mixed package sizes and cost comparison;
3. weighted product exact-amount price calculation;
4. stale-price fallback without fabricated cost;
5. unit conflict fail-closed behavior.

## Not yet integrated / remaining
- The optimizer currently accepts pre-normalized ingredient demands and candidates. The existing recipe endpoints still own matching, store context and catalog refresh.
- No UI, API endpoint or database schema is duplicated or added.
- **Waste-aware reuse across distinct ingredient keys** is not attempted: canonicalization must be conservative and must not merge ingredients that are chemically/culinarily different.
- Basket integration needs a bounded candidate-fetch budget and mapping of current recipe ingredients through existing `recipe_products` / `purchaseQuantityMilli` logic. It must not write observations from previews.
- CI is the next verification gate; only after green CI should integration be considered.
