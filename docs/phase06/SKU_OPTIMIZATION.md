# Phase 06 — deterministic SKU selection

Status: isolated foundation plus authenticated, bounded recipe-ingredient alternatives endpoint. Existing recipe matches and basket remain unchanged.

## Existing work reused

- `lenta-catalog.ts`: the existing Lenta Integration API parser and mapped product records.
- `recipes.ts`: existing product relevance matcher, attribute guards, pet-food guard and explicit aliases.
- `ai-recipes.ts`: existing package parsing and `purchaseQuantityMilli` quantity semantics.
- `catalog.ts`: existing integer-kopeck pricing and price observation infrastructure.
- `promo.ts`: existing private-brand detector.

No new catalog, parser, database table, receipt parser, or ingredient canonicalization system is introduced.

## Added module

`recipe-product-optimizer.ts` is a pure selection layer. It accepts candidate catalog products with their latest price observation and:

1. Reuses the current matcher to reject non-food lexical false positives, out-of-stock products and mismatched explicit attributes.
2. Reuses the existing package quantity calculator. Faced with package ambiguity or an unsupported ingredient unit, it rejects the candidate instead of guessing.
3. Separates weighed products from packaged products: weighed goods use the existing per-kilogram price and exact required quantity; packaged goods use the established package-count calculation.
4. Uses price only if the observation is explicitly fresh, valid UTC, not in the future, and inside the configured freshness window (default 6 hours; hard cap 72 hours).
5. If any fresh priced candidates exist, compares their deterministic line-cost estimates; otherwise it returns a clearly unpriced ranking and does not fabricate a total.
6. Retains the alternatives, rejection reasons and diagnostic counts so a future UI can explain why a SKU was chosen.

## Important boundaries

- The pure selection module does **not** make network requests or write to D1. The endpoint wrapper performs bounded catalog searches and persists the resulting product/price observations through existing catalog statements.
- It does **not** alter persisted recipe matches or basket contents. The route is not yet surfaced in the UI.
- It optimizes one ingredient at a time; it does not yet solve global shared-SKU shopping across the whole plan.
- The result is an explicit alternatives preview route: `GET /api/v1/recipes/:id/optimize-products?start=0`. The route searches up to 3 ingredients per request and 6 products per ingredient, and returns a continuation cursor.
- The Phase 03 bounded pack-combination optimizer remains on a separate branch. It was not copied into Phase 06 because its generic pack model does not express the current Worker distinction between weighed goods priced per kilogram and packaged products bought by whole packs. Reconciliation is still required; do not silently substitute one model for the other.

## Test-only data

The regression tests use synthetic product records to cover:
- cheapest fresh package among alternatives;
- stale-cheap price cannot defeat fresh-price selection;
- weighed-product quantity and per-kilogram calculation;
- unpriced deterministic ranking and own-brand tie-break;
- pet-food guard, stock and duplicate IDs;
- unknown quantity / unsupported units;
- invalid and future timestamps.

These fixtures are not real store inventory.

## Endpoint behavior

- Authenticated recipe ownership is checked before catalog calls.
- Uses the selected store and existing Lenta Integration API channel.
- Caches product metadata and live price observations with the established catalog persistence helper.
- Failed ingredient searches are isolated; the other ingredients in the page can still return options.
- Cursor pages contain at most 3 eligible ingredient searches; candidates are capped at 6 per search. Cursor must be in the range 0..eligibleIngredientCount (inclusive), where the end cursor returns an empty page.
- Selection cost is an estimate based on a just-observed catalog price; receipt data remains the source of actual paid price.
- Route tests cover authentication, ownership, cursor validation, search limits, matcher reuse, failure isolation and cache persistence.
