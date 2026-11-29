# lenta-grocery-ai

Personal grocery, receipts and budget platform around Lenta — zero-cost (GitHub Free + Cloudflare Workers Free).

- Status: [`docs/PROJECT_STATUS.md`](docs/PROJECT_STATUS.md)
- Architecture: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md)
- Deployment: [`docs/DEPLOYMENT_GUIDE.md`](docs/DEPLOYMENT_GUIDE.md)
- Evidence: [`docs/discovery/`](docs/discovery/), [`docs/phase02/`](docs/phase02/)

## Development

```bash
npm ci            # Node 22
npm run ci        # forbidden patterns, lint, typecheck, unit + Worker tests
npm run dev -w @lga/worker   # local Worker with local D1
```


## iPhone receipt sync client

The current working-branch release is **Lenta Sync 1.3.2**. Its active self-update payload is `apps/web/public/lga-sync.js`; an immutable versioned copy and machine-readable compatibility manifest are stored alongside it.

- [Release notes and app API compatibility](docs/releases/LENTA_SYNC_1.3.2.md)
- [Release manifest](apps/web/public/lga-sync-manifest.json)
- [Versioned Scriptable source](apps/web/public/releases/lga-sync-1.3.2.js)

The script is paired with the ingest API contract in `docs/API_SPECIFICATION.md`. Source in this branch is not automatically deployed; publish the Worker only after reviewing and approving the corresponding application changes.
