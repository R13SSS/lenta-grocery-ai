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
