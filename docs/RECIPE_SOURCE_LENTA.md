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


## Live page inspection (2026-11-28)

A fresh public-page check confirmed that the catalog currently reports **5,185 recipes** and exposes pagination through **260 pages** on the listing. A representative recipe detail page exposes a title, servings, ingredient list, numbered preparation steps, and a separate **«Купить ингредиенты»** area with Lenta product cards, product names, card prices, regular prices, and promotion labels.

This is strategically important: Lenta already connects editorial recipes to purchasable catalog items on its own site. Lenta Grocery AI should add value around that existing flow (receipt-aware pantry, actual local-store prices, household preferences, multi-recipe basket deduplication and budget fit), not duplicate the recipe catalogue or claim to own the source content.

**What is verified:** public listing and detail pages are reachable to a normal web client; recipe detail pages visibly expose product recommendations and current price/promo information.

**What is not verified:** a supported public recipe API/export, a stable machine-readable contract, permission for bulk metadata extraction, or a license to store/reuse full ingredient lists, instructions, or images in a commercial product. The detail page may render dynamically and is not evidence that a cloud Worker can fetch it reliably.

### Integration decision

1. Keep official Lenta recipe pages as the source of truth and link users to the original recipe.
2. Keep Lenta's Integration API as the source for current store-specific SKU, stock and price data; do not copy product prices from recipe-page HTML into the app's price database.
3. Do not bulk scrape or persist recipe text/photos. The existing Schema.org adapter remains a parser for explicitly supplied JSON-LD and produces review-required drafts only; it is not permission to crawl.
4. For a commercial pilot, request from Lenta a partner feed/API or written permission for a link-only index and a recipe-to-SKU mapping feed. This is the cleanest path to a durable integration and a stronger sales proposal.
5. The first demo can show an attributed «Открыть рецепт в Ленте» link plus a separately calculated basket from the app's own product catalogue, provided the product mapping is validated.

## Representative public source inspected

- Listing: https://lenta.com/recipes/page/1/
- Detail example: https://lenta.com/recipes/ryba-zapecennaya-pod-sousom-beshamel-4803721/


## Owner-only JSON-LD draft intake (implemented)

The Worker now exposes:

- `POST /api/v1/recipe-sources/drafts` — accepts `{ "sourceUrl": "https://…", "jsonLd": … }`; the JSON-LD can be a parsed object or a pasted JSON string.
- `GET /api/v1/recipe-sources/drafts` — lists up to 100 of the owner's drafts.

Security and data rules:

- Both routes require the normal owner session and same-origin JSON mutation policy.
- The Worker never fetches `sourceUrl`; there is no SSRF or hidden crawler.
- JSON-LD input is capped at 200 KB; extracted ingredient/instruction/tag counts and field lengths are bounded.
- Duplicate owner+URL submissions are idempotent and do not overwrite an existing review decision.
- New rows start with `review_status='review_required'` and `content_permission='unknown'`.
- No raw source data is promoted into the live recipe planner. Approval, ingredient normalization, instruction verification and content permission remain separate human review steps.
- Database migration: `0011_recipe_source_drafts.sql`.

This intake is a developer/admin tool for collecting candidate metadata, not a public user upload feature and not evidence of permission to reuse the source content.


### Review controls

- `PATCH /api/v1/recipe-sources/drafts/:id` lets the owner set `reviewStatus` to `review_required` or `rejected`, and declare `contentPermission` as `unknown`, `link_only`, `metadata_allowed` or `full_content_allowed`.
- Direct approval is deliberately rejected with `409 approval_requires_full_review`. A draft cannot enter the live planner through this route. Approval must wait for normalized ingredient quantities, verified instructions and a rights review.
