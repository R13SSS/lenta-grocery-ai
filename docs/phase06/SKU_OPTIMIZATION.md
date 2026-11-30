# Phase 06 — deterministic SKU selection

Status: deterministic optimizer is integrated into the existing, UI-wired ingredient-alternatives endpoint. No parallel route or duplicate alternatives UI is added.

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

## Integration into existing UI/API

- The existing UI already opens a product-alternatives sheet from each recipe ingredient row. That flow uses `GET /api/v1/recipes/:id/ingredients/:idx/alternatives`; the optimizer now ranks the candidates in this existing route rather than creating a second route or sheet.
- The route performs one bounded Lenta catalog search (16 items maximum), passes candidates through the existing matcher and quantity rules, ranks up to 12 candidates, and returns up to 10 usable priced options for the existing UI.
- Alternatives preview uses live results but does not write price observations; repeated sheet opens therefore do not inflate price history. Confirmed SKU replacement still persists its observation through the existing mutation flow.
- Selecting a replacement still uses the existing `PUT /api/v1/recipes/:id/ingredients/:idx` validation flow, which re-reads the product from Lenta before persisting a match. The optimizer itself does not mutate recipe matches or basket contents.
- It optimizes one ingredient at a time; it does not yet solve global shared-SKU shopping across the whole plan.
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

- Existing route is authenticated and checks recipe ownership.
- Uses selected store and existing Lenta Integration API channel.
- Search result cap is 16; optimizer considers up to 12 and UI receives at most 10 priced options.
- Preview calls do not write product or price-observation rows; only confirmed selection uses the existing mutation persistence flow.
- The UI substitution flow re-reads and validates the selected SKU before changing the recipe match.
- Estimate is from live catalog price, not receipt-paid price.
