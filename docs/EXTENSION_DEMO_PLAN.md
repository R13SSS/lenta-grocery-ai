# Browser extension demonstration plan

## Decision
Build the product as a Manifest V3 browser extension that overlays a lightweight Lenta Grocery AI experience on the real lenta.com website. The extension is an integration shell, not a second store; Lenta remains the source of truth for catalog, product pages, imagery, links, and checkout.

This decision guides current Phase 03.1 work. Do not start a separate UI or rewrite domain core around extension APIs.

## UX concept
- Add a small unobtrusive floating entry point (AI menu) on eligible Lenta pages.
- Open a compact side panel/overlay styled as our own neutral companion surface, not a copy of Lenta branding.
- Offer meal plan, recipe recommendations, servings adjustment, feedback actions, combined ingredients, pantry subtraction, and cost hints.
- Recipe/product taps lead to real Lenta pages. Do not claim checkout or cart actions happened unless completed.
- Clearly identify the overlay as an experimental independent companion.

## MV3 implementation shape (future package)
- apps/extension/manifest.json: Manifest V3, narrow host permissions for https://www.lenta.com/* only.
- apps/extension/src/content/: page detection and small integration adapters.
- apps/extension/src/ui/: overlay shell/components, mounted in Shadow DOM for CSS isolation.
- apps/extension/src/adapters/lenta/: defensive read-only page adapters, feature detection rather than brittle selectors.
- apps/extension/src/background/: minimal lifecycle and local message routing only.
- apps/extension/src/storage/: versioned local preferences/feedback and migrations.
- Shared pure logic remains in domain packages. Never import DOM/browser/extension APIs into domain core.

## Integration principles
1. Domain core first: ranking, feedback, planning, mapping, scaling, basket and pantry are pure functions.
2. DOM is an adapter: selectors and page-state handling belong only under apps/extension.
3. Core must not depend on live Lenta DOM. Initially use bundled reviewed recipe data; page adapters add context when reliable.
4. Read-only by default: no automated checkout/cart mutation.
5. Graceful degradation: changed site DOM disables integration features but must not break the overlay.
6. Privacy-first: no telemetry, third-party analytics, account/cookie scraping, or remote AI calls in MVP. Preferences remain local.
7. Budget hard stop: no paid API or external service. Core runs locally with bundled data.
8. Versioned adapter: provide normalized page context, optional identifiers and safe links; raw page HTML never enters domain modules.

## Planned adapter contract
```ts
type LentaPageContext =
  | { pageType: 'home'; pageUrl: string }
  | { pageType: 'catalog'; pageUrl: string; categoryId?: string }
  | { pageType: 'product'; pageUrl: string; productId?: string; title?: string }
  | { pageType: 'recipe'; pageUrl: string; recipeId?: string; title?: string }
  | { pageType: 'unknown'; pageUrl: string };

interface LentaPageAdapter {
  detect(): LentaPageContext;
  getSafeProductLinks(): readonly { id?: string; title?: string; url: string }[];
  getSafeRecipeLinks(): readonly { id?: string; title?: string; url: string }[];
}
```
The contract is read-only and optional-field-heavy. Never invent identifiers; validated URLs can serve as fallback references.

## Rollout
- E0 — domain core compatibility (current): pure logic, data provenance; no extension imports.
- E1 — overlay skeleton: floating button and Shadow DOM panel, no page scraping.
- E2 — recipe integration: bundled reviewed data, cards/carousel, like/dislike/save/cooked, local preference profile.
- E3 — shopping flow: servings, combined basket, pantry stock, honest cost labels (actual/observed/estimate/unknown).
- E4 — site adapters: detect home/catalog/product/recipe pages and link to real pages; no brittle cart automation.
- E5 — polish: responsive UI, accessibility, empty/error/loading states, fixture-based adapter tests, installation docs and demo recording.

## Preserve during current development
- Framework/browser independent recipe core.
- Provenance and uncertainty on every quantity/price.
- Replaceable data ingestion; bundled JSON is valid for demo.
- No network required for core features.
- Worker APIs may be optional later; the core demo must not require them.
- No merge, deployment, or release without explicit owner approval.
