# Lenta recipe source strategy

**Decision proposed and accepted for product direction:** use the official Lenta recipe catalog as the preferred recipe discovery/content source, instead of building a competing recipe library from scratch.

## Source

The official catalog is at https://lenta.com/recipes/page/1/ and exposes a large catalog with category navigation. The public listing currently reports approximately 5.2k recipes. This confirms a useful discovery source, but it does **not** establish that the site provides a supported public API or grants permission for bulk copying recipe text/photos.

## Product approach

- Recipe cards in Lenta Grocery AI should prioritize recipes from Lenta's official catalog.
- Store a lightweight index only when permitted: stable recipe identifier, title, categories/tags, source URL, and a checked timestamp. Do not copy full instructions, ingredient lists, or photographs without permission/licensing.
- The initial demo can link users to the original recipe page and show a small preview only where allowed.
- Use ingredient/product matching to connect recipe ingredients with Lenta catalog items, promotion snapshots, and basket estimates. This matching and all money/quantity math stay deterministic.
- Personal ranking is local/deterministic: explicit likes and dislikes, saved recipes, swipes, repeat suppression, purchase-frequency signals, promo matches, and variety.
- AI is not required for feed selection, quantities, prices, recipe parsing, or recipe generation. Optional AI may be added later for explainable preference extraction only if a zero-cost provider accessible from Russia is verified.

## Integration research gate

Before implementing catalog import or extraction, inspect the site's public page behavior and verify:
1. Whether a supported API or structured metadata endpoint exists.
2. Terms of use, robots directives, and permission/licensing for use of recipe content and images in a commercial demo.
3. Stable IDs/URLs and pagination/category behavior.
4. Whether source links can be opened from Russia without VPN.
5. The minimum index fields required for a useful card, without copying protected content.

No scraping/bulk extraction of full recipes or images should be implemented until the above gate is satisfied. Avoid fragile HTML scraping as a production dependency; a documented endpoint or permissioned export is preferred.

## User value and demo positioning

This makes the app an intelligent grocery companion for Lenta's existing content: it turns a recipe choice into a personalized basket, shows real catalog prices and promotion matches, and estimates what the user actually needs to buy. The pitch should emphasize incremental basket convenience and relevance—not claim a sales uplift without measured evidence.

## Source

- Official Lenta recipe catalog: https://lenta.com/recipes/page/1/
- Catalog observed during research: about 5,185 recipes, categories, and pagination.
- Research date: 2026-11-28.
