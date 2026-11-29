# @lga/basket-engine

Pure TypeScript basket calculation. No network, AI, persistence, browser globals, or paid services.

## Input and rules

- Recipe quantities are exact non-negative decimal strings/numbers (up to 3 decimal places) or fractions that are exact at 0.001 unit precision (for example \`1/2\` and \`1 1/2\`). Qualitative quantities and fractions such as \`1/3\` are unresolved.
- Base dimensions: mass → grams, volume → milliliters, count → pieces. kg/l and mg conversions are exact; volume is never converted to mass.
- Household units (spoons, cups, pinches, handfuls) remain unresolved. The caller must not guess densities or conversion tables.
- Ingredient grouping uses a normalized exact key: punctuation/spacing/case and ё/е are normalized. No stemming, synonym guessing, or fuzzy matching. A reviewed \`canonicalKey\` may group ingredient names explicitly.
- Pantry quantities are subtracted only for the same canonical key and base dimension.
- Only product records with valid source reference and ISO timestamp evidence are candidates. A null or absent price is unknown; zero is a valid price.
- A store-specific product price is eligible only when \`options.storeId\` exactly matches. With no store filter, store-specific records are excluded.
- One SKU is chosen per ingredient line. Package count is rounded up. Selection minimizes total package spend, then overbuy, unit price, package count, and stable product ID.
- Invalid records are skipped with warnings. Missing products, prices, unsupported units, and calculation bounds never create invented estimates.
- Price freshness is **not** checked; \`observedAt\` is carried for the caller to validate. A complete numeric estimate is not necessarily a current-store estimate.

## Output

Each line reports required quantity, pantry coverage, deficit, product candidates, chosen SKU/package count, package quantity bought, purchased surplus, pantry surplus, and line cost. The overall \`estimatedTotalKopecks\` is null unless all recipe quantities are resolvable and every needed ingredient has a priced product plan. \`knownSubtotalKopecks\` may be partial; never display it as the full basket total.

## Test command

\`npm run test:unit\` from repository root.
