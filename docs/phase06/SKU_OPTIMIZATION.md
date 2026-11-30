# Phase 06 — deterministic SKU selection

Status: isolated foundation, not yet wired into recipe-detail or weekly-plan responses.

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

- This module does **not** make network requests or write to D1.
- It does **not** alter persisted recipe matches, recipe detail, weekly plan, basket or deployed app behavior.
- It optimizes one ingredient at a time; it does not yet solve global shared-SKU shopping across the whole plan.
- The result is a building block for an explicit alternatives/optimization preview endpoint. Before that endpoint is wired, callers must pass the candidate products and their price-observation metadata.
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
