# Catalog-to-basket product layer

Deterministic, provider-independent. The pipeline consumes an explicit catalog snapshot and canonical ingredient dictionary; it never scrapes or fabricates products/prices.

## Flow
1. Validate product records against canonical ingredient IDs, package quantities, units, prices and availability.
2. Scope records to the selected store when snapshot storeId is provided.
3. Match basket quantity groups against pre-reviewed ingredient-linked products.
4. Plan package quantity and choose lowest verified total among eligible candidates.
5. Produce estimated basket total only when the catalog is fresh and every planned line is priced.

## Provider contract
Future Lenta adapter supplies CatalogSnapshot (products, fetchedAt, sourceId, optional storeId). Each product needs stable ID/name, canonical ingredient ID, known package amount/unit, currency, availability and source evidence. Prices are integer kopecks.

## Freshness
Default max age: 14 days. Stale catalog can be used for candidate/package review but total estimate is suppressed. Invalid timestamps fail closed.

## Known limitations
- Product-to-ingredient links are reviewed mappings; no fuzzy text guessing.
- Package planner chooses one product/package option per ingredient; not a multi-product optimization.
- Price and stock accuracy depend on upstream adapter.
- Tests use synthetic fixtures, not real Lenta products.