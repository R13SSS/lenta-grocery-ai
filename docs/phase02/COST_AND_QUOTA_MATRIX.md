# COST_AND_QUOTA_MATRIX — Phase 02 update

| Field | Value |
|---|---|
| Date | 2026-11-26 (MSK) |
| Base | `docs/discovery/COST_AND_QUOTA_MATRIX.md` v1.3 (unchanged, history) |
| Result | **No paid feature activated. No payment method added anywhere. Total cost: 0 RUB.** |

## 1. Verified account plans

| Account | Plan / billing | Status |
|---|---|---|
| GitHub | GitHub Free, Copilot Free; no payment method; 5 budgets $0.00 "Usage blocked" — still $0.00 spent after test runs | VERIFIED |
| Cloudflare | Single subscription **Workers Free — Active**; "No payment method on file"; "Upgrade" never clicked | VERIFIED |

## 2. Free limits relevant to the design

| Item | Free limit | Status |
|---|---|---|
| Workers requests | 100,000/day; over limit → error 1027 | VERIFIED + DOCUMENTED |
| Workers CPU (HTTP, Cron) | 10 ms per invocation | VERIFIED + DOCUMENTED |
| Queue consumer CPU | docs conflict (none listed for Free vs 30 s default) | UNKNOWN (no limit hit) |
| Subrequests | 50 per invocation; D1/Queue binding calls showed 0 subrequests | VERIFIED / PROBABLE |
| Cron Triggers | 5 per account | VERIFIED |
| Queues | 10,000 ops/day (1 op per 64 KB; retries add reads); retention 24 h | VERIFIED + DOCUMENTED |
| D1 | 10 DBs, 5 GB total, 5 M rows read/day, 100 k rows written/day; queries fail when exceeded | VERIFIED + DOCUMENTED |
| Workers Logs | 200,000 events/day | VERIFIED |
| GitHub Actions | $12/month included; blocked after (no payment method) | DOCUMENTED + VERIFIED |
| iPhone (Scriptable, Shortcuts) | Free apps; no cost; runs ~2 s | VERIFIED |

## 3. Actual Phase 02 consumption

| Resource | Consumption |
|---|---|
| GitHub Actions | 2 runs (3 s and ~12 s jobs); budget $0.00 spent |
| Workers | ≈ 30 requests; CPU median ≤ 1.24 ms; 0 CPU-limit errors |
| Queues | 7 messages, 9 deliveries |
| D1 | 1 DB, 5 tables, ≈ 250 rows |

## 4. Resources created (all free)

Workers `lga-phase02-probe`, `lga-phase02-pipeline`; D1 `lga-phase02-db`; Queue `lga-phase02-queue` (consumer: pipeline, batch 1, wait 1 s, max retries 2, concurrency 1; no Cron). Delete after Phase 02 acceptance.

## 5. Fail-closed rules confirmed

1. Bounded queue retries (max 2) — VERIFIED; stale `processing` rows need a watchdog.
2. Idempotency row per unit — VERIFIED.
3. Free limits fail rather than bill (no payment method) — re-check every phase.
4. No paid fallback anywhere.
