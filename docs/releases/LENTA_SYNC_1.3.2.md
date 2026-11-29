# Lenta Sync 1.3.2

**Release status:** source archived in GitHub; not deployed to the live Worker.

## Compatibility

This client is paired with the Lenta Grocery AI ingest API documented in [API_SPECIFICATION.md](../API_SPECIFICATION.md), from branch `phase-04/fix-ingredient-normalizer-ci`.

The compatible application contract provides:

- `GET /api/v1/ingest/config` — date window and list/detail page sizes.
- `POST /api/v1/ingest/list` — creates an ingest run and returns `runId`, `need`, and re-authentication state.
- `POST /api/v1/ingest/details` — submits receipt detail/list-item pairs under that run.
- `POST /api/v1/ingest/finish` — server validates completion; `status: ok` is rejected if any requested receipt is missing, failed, or conflicting.
- `GET /api/v1/ingest/summary` — limited monthly aggregate for the home-screen widget.

The app branch at this release uses D1 schema version 13. Schema version is recorded for traceability; the client relies on the HTTP contract above, not direct database access.

## What changed in 1.3.2

- Widget sync timestamp is saved only after the sync promise settles. A Scriptable timeout no longer suppresses the next scheduled attempt for 20 minutes.
- Receipt-list overflow detection now uses the actual configured page size and accumulated item count. More than 1,000 receipts causes an explicit error before sending a truncated list to the app.
- Transient detail-fetch errors (408, 425, 429 and 5xx) continue through the existing bounded retry schedule.
- The script remains self-updating from the app origin at `/lga-sync.js`; the immutable release snapshot is also stored at `/releases/lga-sync-1.3.2.js`.

## Files in GitHub

| Path | Purpose |
|---|---|
| `apps/web/public/lga-sync.js` | Active self-update payload served by the application |
| `apps/web/public/releases/lga-sync-1.3.2.js` | Immutable copy of this exact release |
| `apps/web/public/lga-sync-manifest.json` | Machine-readable version and API compatibility metadata |
| `docs/releases/LENTA_SYNC_1.3.2.md` | This release record |

## Installation / update

1. Open Scriptable and run the existing `Lenta Sync` script.
2. On the next launch, it checks `/lga-sync.js` on the configured application origin.
3. If the origin serves a higher semantic version, the script replaces its local file. The new code starts on the following run.
4. The first run after publication should be launched manually in Scriptable so the update can complete while the app is active.

The versioned snapshot is for recovery and audit. The self-updater intentionally reads only the root `/lga-sync.js` endpoint.

## Security and privacy

No Lenta password, SMS code, or cookie value is embedded in this release. The script reads the Lenta session inside the Lenta WebView and sends receipt data to the configured Lenta Grocery AI endpoint using the scoped ingest token. Diagnostic data contains cookie names only, never cookie values.

## Publication status

All release source and metadata are committed to the GitHub working branch. This does **not** mean the production Worker has been deployed. Do not distribute the update until the application backend and this client are published together.
