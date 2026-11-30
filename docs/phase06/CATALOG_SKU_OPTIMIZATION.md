# Phase 06 — bounded recipe SKU optimization

## Purpose

This phase reuses the existing Lenta Integration API catalog, product mapper, recipe ingredient matcher, package-quantity rules, D1 catalog cache and dated price-observation store. It does **not** create another catalog or replace the recipe/basket endpoints.

## API

Authenticated owner session:

`GET /api/v1/recipes/:id/optimize-products?start=0`

- `start`: zero-based cursor over eligible recipe ingredients; optional, defaults to `0`.
- At most **3 ingredient searches per request**.
- Each Lenta query returns at most **6 products**.
- Response includes `nextStart` to continue bounded work and `totalEligibleIngredients`.
- Uses the selected user's store (`lenta_store_id`, fallback store 10) and the existing `lo` catalog channel.
- Product/price observations are cached using the same `productStatements` function used by catalog and basket flows.
- Recipe-product matches and basket contents are not changed by this endpoint.
- Search failures are isolated per ingredient; one failed upstream search does not fail the whole response.

## Selection rules

1. Only in-stock SKUs are eligible.
2. The existing `productNameRelevance` matcher is reused, including attribute-compatibility and false-positive filtering. No second matcher is maintained.
3. Existing `purchaseQuantityMilli` determines required quantity and package rounding; this optimizer does not parse package labels independently.
4. Freshness is based on the live search observation time and a strict UTC timestamp check (default 6 hours; bounded configurable age in the pure function).
5. Verified-price options are ordered by estimated line cost, then pack count, relevance and stable product ID.
6. Without fresh price, candidates are ranked by matcher relevance, retailer own-brand tie-break, then stable product ID; cost is left null.
7. Weighed goods are costed per kg; packaged goods per package/piece according to the existing catalog semantics.
8. The endpoint returns alternatives and diagnostics; it does not automatically substitute a recipe's existing matched SKU.

## Cost semantics

Catalog prices are estimates from Lenta Integration API, not receipt-paid amounts. All calculations remain integer kopecks using `@lga/money`. Receipt prices continue to be the source of actual paid costs.

## Limits / not yet done

- This stage ranks single-SKU choices for one ingredient. It is **not yet** the full global basket optimizer across multiple ingredients or interchangeable products.
- The Phase 03 bounded pack-combination optimizer still requires a carefully validated adapter to actual catalog candidates before it can be used end-to-end.
- The UI is not wired to this route yet; it is an API-level capability with worker tests.
- Synthetic catalog items in tests are fixtures only; production search always calls the real Lenta API.

## Test coverage

Pure optimizer tests cover fresh/stale/future price observations, weighted vs package semantics, deterministic fallback, irrelevant/out-of-stock candidates, duplicate identities, invalid quantities and timestamps. Worker-route tests cover authentication, bounded paging, actual matcher use, live catalog calls, price-observation caching and recipe ownership.
