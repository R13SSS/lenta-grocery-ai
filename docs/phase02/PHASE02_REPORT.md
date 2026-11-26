# PHASE02_REPORT — Platform & Integration Spike

| Field | Value |
|---|---|
| Date | 2026-11-26, 01:00–05:15 MSK (UTC+03:00) |
| Recommendation | **GO** (see GO_NO_GO.md) |
| Cost | 0 RUB; no payment method or paid feature anywhere |

## 1. Executive summary

- The zero-cost platform works: Cloudflare Workers Free + D1 + Queues processed bounded, idempotent work units well inside the free CPU limits; GitHub Actions runs within included usage despite the $0 budget.
- Lenta's **public Integration API** is reachable from Cloudflare and GitHub runners.
- Lenta's **website and account API** answer every non-browser cloud request with a **Qrator JavaScript challenge** (HTTP 401); defeating it is out of bounds → cloud-only receipt sync is impossible.
- The owner chose on-device sync (ADR-021). It was verified on the owner's iPhone: a hidden Scriptable WebView fetches the receipt list and details in ~2 s, also when launched from iOS Shortcuts.

## 2. Scope completed

| Step | Status |
|---|---|
| 1 Repository & documentation audit | Done |
| 2 GitHub Actions preflight + smoke test | Done — VERIFIED within included usage |
| 3 Cloudflare preflight | Done — Workers Free, no payment method |
| 4 Owner checklist | Done |
| 5 Authorization gate (Lenta account) | Opened 04:29 MSK for in-page inspection (Chrome) and the iPhone test |
| 6 Minimal infrastructure & tests | Done: reachability probes, Queue + D1 spike, header-origin test, iPhone feasibility. **Cron not executed** |
| 7 Evidence & report | This document set |

## 3. Tests performed

| # | Time (MSK) | Test | Result |
|---|---|---|---|
| T1 | 01:17 | GitHub Actions smoke | Success, 7 s, Actions budget $0.00 spent |
| T2 | 01:28–01:29 | Cloudflare Worker probe (IAD ×2, FRA) | Integration API 200; lenta.com 401 Qrator |
| T3 | 01:46 | GitHub runner probe | Integration API 200; lenta.com 401 Qrator |
| T4 | 01:54 | Queue + D1 spike (20/200-line units, duplicates, forced failure) | All verified |
| T5 | 04:3x | In-page header origin test in the owner's Chrome | Site's own purchases call 200; reconstructed minimal header set: list 200 (8), details 200 (13 items) |
| T6 | 04:39–05:13 | iPhone Scriptable diagnostic v0.2–v0.6 | v0.5/v0.6 success in app and `siri/shortcuts` context, ~1.8–2.0 s |

## 4. Queue / D1 results (T4, synthetic data)

| Check | Result | Status |
|---|---|---|
| Units of 20 and 200 lines, atomic D1 batch | Σ lines = PaySum in kopecks | VERIFIED |
| Idempotency | 3 deliveries → 1 processed, 2 skipped | VERIFIED |
| Bounded retry | 3 deliveries (max retries 2), then dropped; row stays `processing` → watchdog needed | VERIFIED |
| CPU | aggregate median 1.24 ms; 0 "Exceeded CPU Time Limits" | VERIFIED (aggregate) |
| Queue-consumer CPU ceiling on Free | not reached; docs conflict | UNKNOWN |
| Subrequests from binding calls | 0 counted | PROBABLE |
| Cron | code ready, not executed | DOCUMENTED |

## 5. Unresolved issues

1. Long-term Lenta session behaviour (owner: ~1 month) — daily iPhone automation logs it.
2. Session-token re-creation via HTML fetch (v0.5 fallback) not yet exercised.
3. Cron execution test.
4. Queue consumer CPU ceiling on Free.
5. Lenta terms of use; refund format; history retention.

## 6. Resources to clean up after acceptance

Cloudflare: Workers `lga-phase02-probe`, `lga-phase02-pipeline`; D1 `lga-phase02-db`; Queue `lga-phase02-queue`. GitHub: the two Phase 02 workflows (run only when their own files change).
