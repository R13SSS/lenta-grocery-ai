# PHASE02_PREFLIGHT_LOG — Lenta Grocery AI

| Field | Value |
|---|---|
| Phase | 02 — Platform & Integration Spike, Steps 1–4 + GitHub Actions smoke test |
| Date | 2026-11-26, ~01:00–01:20 Europe/Moscow (UTC+03:00) |
| Mode | Read-only inspection by Claude; the Phase 02 branch and the smoke workflow were created **by the owner** in the GitHub web UI on Claude's instructions (Claude had no push access at that time). No Cloudflare resources created, no budgets touched, `main` untouched, no Lenta requests made |
| Identifiers | Account IDs, e-mails and `workers.dev` subdomain intentionally not recorded |

## 1. Repository audit (Step 1)

| Item | Result | Status |
|---|---|---|
| Branches (before Phase 02) | `main`, `docs/phase-01-finalization` | VERIFIED |
| `main` HEAD | `5c9f9b7` "Initial commit", only `README.md`; no workflows — unchanged | VERIFIED |
| Docs branch HEAD | **`4fb0bbc`** (not `b71d8d6`): follow-up commit recording branch/commit verification (+10/−10) | VERIFIED |
| Pull requests | None | VERIFIED |
| `docs/discovery/` | 14 documents + `history/v1.2/` | VERIFIED |
| `PROJECT_STATUS.md` | Did not exist on any branch | VERIFIED |
| Phase 02 branch | `phase-02/platform-integration-spike` from `docs/phase-01-finalization`; owner commits `196656c`, `a927afd` | VERIFIED |
| GitHub App "Claude" access | "Only select repositories" → `R13SSS/lenta-grocery-ai` | VERIFIED |
| Claude push access | Blocked during Phase 02 (session permission check); granted at 05:16 MSK for Phase 03 | VERIFIED |

## 2. GitHub Actions preflight (Step 2)

| Item | Result | Status |
|---|---|---|
| Plan | GitHub Free ($0.00/month); Copilot Free | VERIFIED |
| Payment method | Billing-information form empty; next payment "-" | VERIFIED as displayed |
| Budgets | 5 account budgets, each `$0.00 / $0.00 spent`, **Usage blocked**: Packages, Codespaces, Git LFS, Actions, All AI Credit SKUs | VERIFIED (re-checked after test run) |
| Repo Actions permissions | "Allow all actions and reusable workflows" | VERIFIED |
| Repo secrets | None | VERIFIED |
| Included usage (Free) | **$12/month** of compute; Linux 2-core $0.006/min (≈2,000 min) | DOCUMENTED |
| No payment method | Usage blocked once included compute is consumed | DOCUMENTED |
| `workflow_dispatch` | Requires the workflow on the default branch → replaced by a `push` trigger restricted to the Phase 02 branch and the workflow's own path (owner approved) | DOCUMENTED |
| **TQ16 / R31** — does the $0 budget block included usage? | **No.** Job ran; budget $0.00 spent; gross $0.07 → $0.08 fully offset by included usage | **VERIFIED** |

Smoke test: run #1 (id 45711962405), success, 7 s total / 3 s job, runner time `2026-11-25T22:17:38Z`, output `lga-phase02 actions smoke: OK`.

## 3. Cloudflare preflight (Step 3)

| Item | Result | Status |
|---|---|---|
| Subscriptions | Exactly one: **Workers Free — Active** | VERIFIED |
| Payment method | **"No payment method on file"** | VERIFIED |
| Existing resources | None (Workers, D1, KV, Queues, API tokens) | VERIFIED |
| Free limits (dashboard) | 100,000 requests/day; 10 ms CPU per invocation; **50 subrequests per request**; 100 Workers; **5 Cron Triggers**; D1 5 GB total, 5 M rows read/day, 100 k written/day, 10 DBs; Queues 10,000 ops/day | VERIFIED |
| Workers limits page (2026-11-19) | Queue consumer CPU not listed for Free; Cron/Queue wall clock 15 min; over request limit → Error 1027 | DOCUMENTED |
| Queues limits page (2026-10-30) | Free retention 24 h; consumer CPU 30 s default (inconsistent with Workers page) | DOCUMENTED (conflicting) |
| Queues pricing (2026-10-30) | 1 op per 64 KB written/read/deleted; over-limit behaviour on Free not documented | DOCUMENTED / UNKNOWN |
