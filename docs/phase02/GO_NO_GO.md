# GO_NO_GO — Lenta Grocery AI (Phase 02)

| Field | Value |
|---|---|
| Date | 2026-11-26 (final 05:15 MSK) |
| Overall | **GO** — zero-cost Cloudflare platform + catalog from the cloud + receipts fetched on the owner's iPhone (ADR-021, VERIFIED). Cloud-only access to the Lenta account: **NO-GO** (Qrator) |

## 1. Critical assumptions

| # | Assumption | Decision | Evidence |
|---|---|---|---|
| 1 | Cloudflare Free reaches the necessary Lenta endpoints | Public Integration API **GO**; `lenta.com` account API **NO-GO** (Qrator JS challenge) | CLOUD_REACHABILITY_MATRIX.md |
| 2 | Owner's receipt list/details accessible from that environment | **NO-GO from the cloud**; **GO from the owner's iPhone** (hidden Scriptable WebView: list 200, details 200, ~2 s) | IPHONE_FEASIBILITY_LOG.md |
| 3 | Session maintained without repeated SMS | Owner reports the Lenta login lasts about a month (owner statement, 2026-11-26); passport cookie expiry 30 days (Phase 01); multi-day behaviour being logged by the daily iPhone automation | AUTH_SESSION_TEST_LOG.md |
| 4 | Work fits free CPU and quota limits | **GO** — 200-line unit in a Queue consumer, median CPU ≈ 1 ms, 0 CPU-limit errors | COST_AND_QUOTA_MATRIX.md |
| 5 | Queue + D1 + Cron support the bounded model | Queue **GO**, D1 **GO**; Cron DOCUMENTED only (not executed) | PHASE02_REPORT.md |
| 6 | Entirely free, no billing path | **GO** | COST_AND_QUOTA_MATRIX.md |
| 7 | Operates without the owner's PC | **GO** — cloud + iPhone; the PC is not involved | IPHONE_FEASIBILITY_LOG.md |
| 8 | Remaining blockers acceptable | **Yes** — open items are observations (session lifetime, Cron run), not blockers | — |
| — | GitHub Actions usable at $0 budget | **GO** (secondary only) | PHASE02_PREFLIGHT_LOG.md |

## 2. Decision taken (ADR-021, owner, 2026-11-26 04:27)

Receipts are fetched on the owner's iPhone by a Scriptable script launched by an iOS Shortcuts automation: hidden WebView → `lenta.com/robots.txt` → same-origin `GET /api-gateway/v1/purchases` (+ `/details`) with headers taken from the page's own cookies → POST receipts to the Worker with a write-only ingest token. Fallback: a bookmarklet in any browser where the owner is logged in. Rejected: cloud headless browser, cookie replay, UA spoofing (ADR-020).

## 3. Safe to implement next

- Phase 03 Foundation: monorepo, money and Lenta-time cores, D1 STRICT migrations, Worker skeleton, owner auth, CI/deploy on Cloudflare Free.
- Then: ingest endpoint + production iPhone sync script (Phase 04), catalog module (Phase 06).

## 4. Architecture changes

- ADR-008 (direct HTTP from the cloud with stored Lenta tokens) → **superseded by ADR-021**. Lenta tokens are never stored in the cloud; `K_VAULT`/envelope-to-Actions machinery for Lenta credentials is no longer needed.
- ADR-016: Cron stays primary for cloud tasks (catalog refresh, summaries, watchdog on `last_ingest_at`); receipt freshness depends on the iPhone automation (daily) and manual runs.
- GitHub Actions is not a Lenta fallback (same Qrator result); keeps CI/deploy and backups.
