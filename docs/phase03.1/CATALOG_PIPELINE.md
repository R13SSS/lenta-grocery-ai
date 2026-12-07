# Catalog-to-basket product layer

Deterministic, provider-independent. The pipeline consumes an explicit catalog snapshot and canonical ingredient dictionary; it never scrapes or fabricates products/prices.

## Flow
1. Validate product records against canonical ingredient IDs, package quantities, units, prices and availability.
2. Scope store-specific records to an exact selected store ID. Records assigned to another store or with no store assignment are excluded from a store-scoped snapshot.
3. Match basket quantity groups against pre-reviewed ingredient-linked products.
4. Run bounded multi-SKU package optimization per ingredient. The objective uses fresh verified prices when available; otherwise it minimizes package count and excess quantity without emitting a price.
5. Produce an estimated basket total only when the catalog is fresh, the source ID and selected store ID are non-empty, every ingredient has a compatible plan, and every planned line has a fresh verified price and explicitly confirmed availability.

## Provider contract
A future Lenta adapter supplies `CatalogSnapshot` (products, `fetchedAt`, non-empty `sourceId`, selected `storeId`). Each product needs a stable ID/name, canonical ingredient ID, known package amount/unit, currency, availability and source evidence. Prices are integer kopecks. The domain layer does not establish that a synthetic or imported record is a live Lenta offer.

## Freshness and provenance
Default catalog max age: 14 days. Stale catalogs can support candidate/package review, but totals are suppressed. Invalid or future timestamps fail closed. Product prices additionally require `availability: available` and a valid, non-future `verifiedAt` within the configured price age (14 days by default). An unknown stock state may remain a candidate for manual review, but it cannot contribute to a priced basket total. Missing source ID or selected store ID blocks the store-specific total.

## Optimization limits
The optimizer searches bounded integer combinations across package sizes/SKUs for one ingredient. It supports only exact units and g/kg or ml/l conversions. Search truncation is surfaced in diagnostics and warnings; a truncated result is not described as globally optimal.

## Known limitations
- Product-to-ingredient links are reviewed mappings; no fuzzy text guessing.
- Availability and price correctness depend on upstream evidence and are not verified against Lenta's live systems here.
- Tests use synthetic fixtures, not real Lenta products.
