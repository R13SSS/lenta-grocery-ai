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
