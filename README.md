# lenta-grocery-ai

Personal grocery, receipts and budget platform around Lenta — zero-cost (GitHub Free + Cloudflare Workers Free).

- Status: [`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md)
- Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Browser extension demo plan: [`docs/EXTENSION_DEMO_PLAN.md`](docs/EXTENSION_DEMO_PLAN.md)
- Deployment: [`docs/DEPLOYMENT_GUIDE.md`](docs/DEPLOYMENT_GUIDE.md)
- Developer configuration / future admin console: [`docs/DEV_ADMIN_CONFIG.md`](docs/DEV_ADMIN_CONFIG.md)
- Evidence: [`docs/discovery/`](docs/discovery/), [`docs/phase02/`](docs/phase02/)

## Development

```bash
npm ci            # Node 22
npm run ci        # forbidden patterns, lint, typecheck, unit + Worker tests
npm run dev -w @lga/worker   # local Worker with local D1
```


## Live product catalog in the browser extension

The Lenta companion extension includes a read-only live catalog tab: choose a store from the fetched store list, select delivery or pickup channel, search products, view current catalog prices/discounts and open product pages. API calls run through a Manifest V3 background worker; this feature is not yet connected to the recipe-generated basket. Prices and stock are online-catalog signals, not guarantees of shelf availability.


## Recipe-to-catalog basket prototype

The extension recipe card can open a recipe-specific ingredient list in the Catalog tab. Each ingredient is searchable in the selected store. Catalog products expose conservative package-size parsing (simple units and explicit multipacks); where the recipe quantity and package size are both understood, the suggested number of packages is prefilled. The user can adjust pack count and add priced products to a persistent local basket. Basket totals are calculated from catalog price snapshots, items from multiple stores cannot be mixed, and basket data remains local to extension storage.

This is not yet automatic product matching: catalog products are not confidently assigned canonical ingredient IDs, so the user confirms each product. Unparsed ingredient quantities or product packaging remain manual and do not drive automatic pack calculations.


### Conservative product compatibility checks

The live catalog ranking now calls the same domain-level product-variant rules used by recipe/catalog matching. Explicit substitutes and incompatible processing forms (for example cheese product vs cheese, spread vs butter, powdered milk vs ordinary milk, or drinkable yogurt vs natural yogurt) are marked incompatible and cannot be added to the basket from that result. The check is conservative and rule-based; it does not certify full ingredient identity, allergens, or composition.

## Repository audit — 2026-12-06

### Corrected in this pass
- Vitest now includes `apps/extension/**/*.test.js`; previously the extension helper tests were not part of the CI unit-test command.
- Fixed extension test import paths exposed by enabling those tests.
- Catalog matching now resolves reviewed aliases through the canonical ingredient registry. Ambiguous names return manual review; unresolved lexical matches cannot receive the high-confidence label.
- Added common reversed-order cheese aliases and inflection-aware matching for short Russian food words.
- Fixed the Lenta catalog package parser for singular/plural Russian piece labels (`штука`, `штук`).
- Fixed plant-based beverage modifier recognition in both word orders and inflected forms.
- Declared the MV3 service-worker `importScripts` global for ESLint.
- Removed forbidden `Math.round` use from extension quantity/relevance helpers.
- Receipt scanner branch: relaxed session-header capture so it requires a session token plus one device identifier, rather than four overlapping header names simultaneously. This change is on the separate receipt-scanner branch and is not yet integrated into PR #5.

### Remaining product-level blockers (not honestly marked complete)
- The extension home feed still contains three embedded sample recipes. The full Lenta recipe crawler/parser and broad recipe catalogue are not present in this repository branch; therefore the demo does not yet deliver the intended thousands-of-recipes experience.
- Nutrient calculation has an import/calculation foundation but no populated, reviewed nutrient records. Nutritional suggestions must remain disabled/low-confidence until verified records and recipe-to-food mappings exist.
- Temporal intake analysis exists as a pure domain module; persistent meal-history capture and live UI integration are not complete.
- Receipt import is isolated in draft PR #6. It has not been browser-verified against a live authenticated Lenta session after the header-capture correction.
- Catalog API adapter and UI have unit-level coverage, but store selection, live availability/price freshness and product matching still need a real browser smoke test. Prices are snapshots, not purchase guarantees.
- AI provider is intentionally not connected. The deterministic local experience remains available; conversational AI cannot return model answers until a provider is supplied. No paid provider is configured.
- The extension bundle is generated during build and is not committed as a source file. Run `npm run build:extension-domain` before loading the unpacked extension manually; CI packages the generated bundle.
- No production deployment or real-store transaction has been tested. PR #5 and PR #6 remain drafts.

### Validation discipline
- The newly expanded CI run surfaced real defects in previously unexecuted extension tests. Those defects are being corrected rather than treating test inclusion itself as success.
- A green CI run is still required before this milestone is called validated.
