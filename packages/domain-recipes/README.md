# Recipe → Shopping Basket workflow

The `buildShoppingWorkflow` API composes the existing recipe mapping, quantity summary, catalog matcher, and package optimizer into one deterministic operation.

## What it does
1. Takes a selected meal plan and recipe mapping results.
2. Includes **only approved ingredient mappings** in the normalized basket. Suggested/ambiguous/unresolved lines stay in review and never become catalog matches.
3. Scales quantities when both recipe base servings and requested servings are known; retains warnings when scaling cannot be done.
4. Aggregates ingredient amounts only when quantities parse and units are identical. It does not silently convert or guess units.
5. Matches grouped ingredients to store catalog products and plans package quantities.
6. Returns a cost estimate only when the catalog and all selected prices meet the existing freshness/verification rules.

## Status values
- `ready`: ingredient mapping, quantities, catalog matches and fresh price coverage are sufficient for an estimate.
- `mapping-review`: recipe lines or recipe data need manual review.
- `catalog-incomplete`: a catalog match, unit quantity, or quantity aggregation is missing/uncertain.
- `price-incomplete`: basket matching is available, but a complete fresh price estimate is not.

These statuses are conservative. The result can contain useful partial matches and package plans while withholding the total.

## API example

```ts
import { buildShoppingWorkflow } from '@lga/domain-recipes';

const result = buildShoppingWorkflow({
  plan: { id: 'dinner', recipes: [{ recipeId: 'recipe-1', servings: 3 }] },
  mappedRecipes: reviewedMappings,
  ingredients: canonicalIngredientDictionary,
  catalog: catalogSnapshot,
  options: { now: new Date().toISOString(), usePantry: false },
});

if (result.estimatedTotalKopecks !== undefined) {
  // Display as a basket estimate, never as a guaranteed checkout price.
}
```

This module is pure domain logic: it does not fetch Lenta data, write storage, invoke an AI provider, or accept unreviewed ingredient identities. Real catalog integration and UI rendering remain separate follow-up work.


## Automatic product variant safety

Catalog candidates are screened for semantic modifiers independent of brand/manufacturer: flavored (chocolate, berry, vanilla, banana, caramel, coffee), sweetened, smoked, marinated, spicy, seasoned, frozen, dried, canned, instant, ready-to-eat, and concentrated/paste. A detected modifier is excluded unless the recipe context explicitly requests it. This prevents a mis-mapped product (e.g. chocolate milk in porridge) from entering the basket. Russian matching uses Unicode-aware boundaries rather than JavaScript's ASCII-oriented `\\b`, so inflected Cyrillic product names are detected. This remains a conservative heuristic, not a complete semantic classifier; unmatched and unusual variants need further safeguards.


## Live Lenta Integration API (extension adapter)

The extension now includes a read-only client for the public Lenta Integration API, routed through its Manifest V3 background service worker so browser cross-origin access can use declared host permissions. It exposes store listing, nearest-store lookup, product search/details, categories, and category-product paging. Prices remain integer kopecks; raw package-size text is preserved rather than guessed into domain quantity units. API errors are surfaced, not silently converted into empty results. This is an API bridge only—the recipe feed and shopping basket UI have not yet been connected to live catalog results.
