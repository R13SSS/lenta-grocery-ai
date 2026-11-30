# Browser extension demonstration plan

## Decision and role

Build a private Manifest V3 browser extension that overlays a lightweight Lenta Grocery AI experience on the real lenta.com website. The extension is **a temporary presentation/integration shell**, not a second store or a public release product. It lets us demonstrate the proposed experience while the project is waiting for commercial review.

After a purchase/handoff, the extension should be removed and the core capability integrated into Lenta's native website/application. Lenta becomes the host for presentation, settings, connections, catalog, account context and any cart/checkout integration.

Do not create a product dependency on this extension, its storage, its runtime, its settings page or its page scraping.

## UX concept

- Add a small unobtrusive floating entry point on eligible Lenta pages.
- Open a compact side panel/overlay styled as a neutral companion.
- Offer meal planning, recipe recommendations, servings adjustment, feedback actions, combined ingredients, pantry subtraction and honest cost hints as these phases are implemented.
- Recipe/product taps lead to actual Lenta pages. Do not claim checkout/cart actions happened unless the host confirms.
- Clearly identify the overlay as a private experimental demonstration where appropriate.
- Shopper preferences are shown and edited in the overlay during the demo. Developer controls are separate and only for the demonstration owner.
- The extension remains locally installed and usable offline; no external hosted settings mini-site is required.

## Architecture shape

- `apps/extension/manifest.json`: MV3 demo shell, narrow host scope.
- `apps/extension/src/content/`: demo page detection and integration adapters.
- `apps/extension/src/ui/`: overlay components, isolated with Shadow DOM.
- `apps/extension/src/adapters/lenta/`: defensive, read-only demo adapters; feature detection rather than brittle selectors.
- `apps/extension/src/background/`: minimal extension lifecycle/message routing.
- `apps/extension/src/storage/`: versioned demo-local preferences/feedback and migrations.
- `apps/extension/settings.html`: temporary developer control page for demonstrating configuration/connectors.
- Shared pure logic remains in domain packages. Never import DOM/browser/extension APIs into the domain core.

## Settings and connection strategy

The demo settings page is **not the future product's admin UI**. It is a temporary surface to expose and illustrate configurable values and connection points that Lenta developers could later wire into their existing internal systems.

Controls should map to a configuration schema or adapter connection contract—not have behavior trapped in the page itself. Supported adapters/providers are configurable; adding a new adapter/capability still requires code. For commercial integration, the extension settings page is removed, and Lenta's existing tools/site configuration own these values.

Avoid building a separate settings site, role/permission system, or consumer-facing developer controls as product features. This extension is private and is not intended to be released to shoppers.

## Integration principles

1. Domain core first: ranking, feedback, planning, mapping, scaling, basket and pantry remain pure functions.
2. Extension DOM is a temporary host adapter, not a core dependency.
3. Core must not depend on live Lenta DOM. Initially use bundled reviewed recipe data; page adapters provide context only when reliable.
4. Read-only by default: no automated checkout/cart mutation.
5. Graceful degradation: changed site DOM may disable demo context features but must not break the overlay.
6. Privacy-first: no telemetry, analytics, account/cookie scraping or remote AI calls in MVP. Preferences remain local.
7. Budget hard stop: no paid API or external service. Core runs locally with bundled data.
8. Versioned adapter: provide normalized page context, optional identifiers and safe links; raw page HTML never enters domain modules.
9. Keep configuration host-agnostic: the core receives a validated config snapshot, never reads extension storage directly.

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

This demo contract is read-only and optional-field-heavy. Never invent identifiers; validated URLs can serve as fallback references. The commercial version should use Lenta's supported internal APIs/contracts wherever available rather than browser scraping.

## Rollout

- E0 — domain core compatibility: pure logic, data provenance; no extension imports.
- E1 — overlay skeleton: floating button and Shadow DOM panel, no page scraping.
- E2 — recipe integration: bundled reviewed data, cards/carousel, like/dislike/save/cooked, local preference profile.
- E3 — shopping flow: servings, combined basket, pantry stock, honest cost labels (actual/observed/estimate/unknown).
- E4 — demo site adapters: detect home/catalog/product/recipe pages and link to real pages; no brittle cart automation.
- E5 — polish: responsive UI, accessibility, empty/error/loading states, fixture-based adapter tests, installation docs and demo recording.
- E6 — demo developer controls: typed settings schema/defaults/validation/migrations, local control page, JSON backup/import, then wire settings snapshots through ranking, meal planning, scaling and cost display.

## Preserve during current development

- Framework/browser independent recipe core.
- Provenance and uncertainty on every quantity/price.
- Replaceable data ingestion; bundled JSON is valid for demo.
- No network required for core features.
- Worker APIs may be optional later; core demo must not require them.
- No merge, deployment, or release without explicit owner approval.
- The future Lenta integration must not require this extension or its separate settings page.
