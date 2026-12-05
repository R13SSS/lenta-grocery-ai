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
