# RISKS_AND_DECISIONS — Lenta Grocery AI

| Field | Value |
|---|---|
| Document status | Version **1.3** (Phase 01.2). Living document. |
| Date | 2026-11-26 |
| Scales | Probability (P) and Impact (I): 1–5. Severity = P × I: ≥ 15 Critical, 8–14 High, 4–7 Medium, ≤ 3 Low. |

## Revision history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-25 | Initial register and ADRs (VPS primary). |
| 1.1 | 2026-11-25 | Receipt endpoints captured (R1/R16 lowered); owner answers → Cloudflare Free primary; R20–R22 added. ADR-013 wrongly stated the repository as created/accepted. |
| 1.2 | 2026-11-26 | Audit: ADR-013 corrected (repository **not** created; 403); ADR-002 money representation changed to safe-integer `number`; ADR-005 split into confirmed (no paid VPS) vs. pending confirmation (0 ₽ overall); scheduling, CPU pipeline, receipt identity, timestamp parser, refunds, key separation, AI model and GigaChat eligibility decisions added; risks R23–R30 added; resolved/obsolete items marked, none deleted. |
| 1.3 | 2026-11-26 | Phase 01.2: owner confirmed **strict 0 RUB/month for all services** (OPEN-Q6 resolved, ADR-005b ACCEPTED); R2 and Cloudflare Email Sending marked not approved; notifications → Web Push + in-app; account readiness verified (see ENVIRONMENT_READINESS.md). v1.2 preserved in `history/v1.2/`. |

## 1. Risk register

| ID | Risk | P | I | Sev | Mitigation | Phase |
|---|---|---|---|---|---|---|
| R1 | Account endpoints (captured 2026-11-25) unusable from a server context | 2 | 5 | High (10) | Phase 02 server-side test; Actions fallback; manual import last resort | 02 |
| R2 | Lenta token lifetime short / refresh unusable from server → frequent SMS logins | 3 | 4 | High (12) | Measure in Phase 02; guided re-auth; tolerant sync | 02/04 |
| R3 | Qrator blocks or rate-limits the production egress | 3 | 4 | High (12) | Low rate; back-off; `BLOCKED_BY_EDGE` state; Actions fallback | 02 |
| R4 | Lenta changes its private API | 4 | 3 | High (12) | Raw payloads; strict Zod; fixtures; fail closed | 04+ |
| R5 | Lenta terms prohibit automated access to own account | 2 | 4 | High (8) | Review terms in Phase 02; owner decides | 02 |
| R6 | User cannot reach Cloudflare from Russia without VPN | 4 | 2 | High (8) — **accepted** by owner | Cached widget values; document VPN need | 02 |
| R7 | Qrator rejects both Cloudflare and GitHub-runner egress → no free cloud path | 2 | 5 | High (10) | Test both before building; escalate as blocker | 02 |
| R8 | GigaChat Freemium unavailable to a newly registered account | 3 | 2 | Medium (6) | **Eligibility UNVERIFIED** (docs: from 2026-09-01 new clients buy via cloud.ru); AI works without GigaChat (Workers AI) | 02/07 |
| R9 | AI structured output unreliable in Russian | 3 | 2 | Medium (6) | Zod validation, bounded retries, evaluation suite | 07 |
| R10 | Foreign AI providers used against regional terms | 2 | 3 | Medium (6) | Groq/Gemini/OpenAI/OpenRouter excluded (ADR-007) | All |
| R11 | Incorrect money values | 2 | 5 | High (10) | Safe-integer kopecks, helpers, STRICT tables, CHECKs, reconciliation, property tests | 03+ |
| R12 | Wrong product matching | 2 | 3 | Medium (6) | Identifier-first (VERIFIED ids); review queue | 06 |
| R13 | Secrets leak | 2 | 5 | High (10) | Separate keys per runtime; log allow-list; secret scanning; no TLS bypass | 03+ |
| R14 | Data loss | 2 | 4 | High (8) | D1 Time Travel (7 days Free) + nightly encrypted export; restore drills | 03/08 |
| R15 | Online catalog price ≠ shelf price | 3 | 2 | Medium (6) | Label estimates; prefer recent receipt prices | 06 |
| R16 | ~~Barcodes unavailable~~ | 1 | 2 | Low (2) | Mitigated by verified catalog ids | — |
| R17 | Integration API instability (`cc` 500, sort order) | 3 | 2 | Medium (6) | Use `lo`; defensive parsing | 06 |
| R18 | Knowledge loss between chat sessions | 3 | 3 | High (9) | Docs in repo + Claude Project; ADRs; revision histories | All |
| R19 | Free tiers change (Workers, D1, Queues, Workers AI, Actions, GigaChat) | 3 | 3 | High (9) | Re-verify at each phase start; adapters; quota states; no automatic paid upgrade | All |
| R20 | Lenta exposes limited history (oldest seen 2026-09-09; cause UNKNOWN) | 2 | 3 | Medium (6) | Frequent sync; staleness alerts; ask owner (OPEN-Q5) | 04 |
| R21 | Workers Free 10 ms CPU exceeded | 3 | 3 | High (9) | Cron only enqueues; Queue consumers do work; precomputed summaries; CPU acceptance metrics; move unit types to Actions if needed | 02–04 |
| R22 | Workers AI free models weak in Russian | 3 | 2 | Medium (6) | Phase 07 evaluation across 3 candidates | 07 |
| R23 | Queue consumer CPU on Free is lower in practice than documented (30 s) | 2 | 3 | Medium (6) | Measure in Phase 02; escalation path to Actions | 02 |
| R24 | GitHub Actions schedules delayed/dropped | 4 | 2 | High (8) | Actions never primary; watchdog; manual dispatch; cursor-based recovery | 04 |
| R25 | Receipt `Id` not globally unique | 2 | 4 | High (8) | Composite identity + content fingerprint; CONFLICT state; no unverified UNIQUE | 04 |
| R26 | Lenta fixes the `Z` timestamp (switches to real UTC) silently | 2 | 4 | High (8) | Invariant `date(DeliveryDateTime) == DeliveryDate` → PARSE_FAILED + alert | 04 |
| R27 | Refund payloads differ from sales | 3 | 3 | High (9) | Refund ingestion pending evidence; unknown structures fail closed | 04+ |
| R28 | Workers AI model deprecated (as happened 2026-11-20) | 3 | 2 | Medium (6) | Model id in config; catalog/deprecation check each phase; ≥ 2 candidates | 07 |
| R29 | ~~Budget scope ambiguous~~ — **closed 2026-11-26**: owner confirmed strict 0 RUB/month for all services | — | — | Closed | — | 01.2 |
| R31 | A $0 GitHub Actions budget with "Usage blocked" status might also block included minutes in private repos (dashboard shows 100 % / Usage blocked at $0.00 spent) | 2 | 3 | Medium (6) | First Phase 02 step: run a trivial `workflow_dispatch` job in the private repo and confirm it runs within included minutes; never delete or raise the budget | 02 |
| R32 | Web Push delivery from Apple's push service to the owner in Russia unreliable | 3 | 2 | Medium (6) | In-app banner and widget state as primary signals; Web Push optional | 04 |
| R30 | GitHub repository cannot be created by the integration (403) | 4 | 2 | High (8) | Owner creates it (OWNER-A2) | 02 |

## 2. Architecture decisions

Statuses: **ACCEPTED** (mandated by project rules, owner decision, or verified constraint), **PROPOSED** (recommended), **OPEN**, **SUPERSEDED**.

| ID | Decision | Status | Rationale / consequences |
|---|---|---|---|
| ADR-001 | TypeScript modular monolith; domain without I/O; ports/adapters | ACCEPTED | Project rules |
| ADR-002 | ~~Money as `bigint` kopecks~~ → **Money as integer kopecks in JS `number`, `Number.isSafeInteger` enforced, SQLite `INTEGER` in STRICT tables, domain bound ±10¹¹ kopecks, helpers only; Lenta decimals parsed from `String(value)` without float arithmetic; no BigInt** | ACCEPTED (revised 1.2) | D1 binding: "BigInts are not yet supported", integers safe up to `Number.MAX_SAFE_INTEGER` |
| ADR-003 | AI never authoritative for financial data; all output schema-validated | ACCEPTED | Project rules |
| ADR-004 | Hosting: Cloudflare Workers Free + D1 + Queues + KV; GitHub Actions secondary. (v1.0 Russian VPS: **SUPERSEDED**) | PROPOSED | Only free cloud option; Phase 02 must prove Lenta reachability (R7) and CPU fit (R21, R23) |
| ADR-005a | No paid VPS | ACCEPTED (owner, 2026-11-25) | — |
| ADR-005b | **Strict 0 RUB/month for all services**; no payment methods, trials, promotional credits, paid overages, automatic upgrades or paid fallback providers; application-level caps below every free quota; fail-closed on exhaustion | **ACCEPTED** (owner, 2026-11-26) | Excludes R2, Email Sending, Workers Paid, paid AI, domains; see COST_AND_QUOTA_MATRIX.md |
| ADR-006 | D1 as system of record | PROPOSED | Batch-only atomicity; 7-day Time Travel on Free → nightly export |
| ADR-007 | AI: Workers AI interactive (candidates `@cf/google/gemma-4-26b-a4b-it`, `@cf/zai-org/glm-4.7-flash`, `@cf/openai/gpt-oss-20b`); GigaChat batch via Actions **if eligible**; no paid providers; Groq/Gemini/OpenAI/OpenRouter excluded. (`@cf/nvidia/nemotron-3-120b-a12b` removed: deprecated 2026-11-20) | PROPOSED | Free allocation is a hard ceiling; app cap 8,000 Neurons/day |
| ADR-008 | Lenta access by direct HTTP with owner tokens; browser only for re-auth assistance | PROPOSED | Depends on Phase 02 |
| ADR-009 | Re-auth method (a) SMS via our app, (b) assisted browser, (c) manual token import | OPEN-D4 | Phase 02 |
| ADR-010 | Catalog from official Integration API (store 46, channel `lo`) | PROPOSED | Verified working |
| ADR-011 | SPA served by the same Worker | PROPOSED | Same origin |
| ADR-012 | Notifications: in-app banner + widget state (primary), Web Push to the PWA (optional); no paid messaging; Telegram not relied on | PROPOSED (was OPEN-D8) | Telegram restricted in Russia (RKN, from 2026-02-10) |
| ADR-013 | ~~Repository created by Claude (ACCEPTED)~~ → **Dedicated private repo `lenta-grocery-ai` to be created by the owner**; Claude then pushes docs to `research/phase-01-discovery`. Verified 2026-11-26: repo does **not** exist; `korzina` last push 2026-11-25T17:18Z (before this work), untouched | ACCEPTED (corrected 1.2) | GitHub integration returned 403 on creation |
| ADR-014 | Accounting months in configured TZ, default `Europe/Moscow` | PROPOSED | — |
| ADR-015 | **CPU-bounded pipeline**: Cron enqueues only; one work unit per Queue message; idempotency keys; leases; resumable cursors; measured CPU acceptance | PROPOSED | Workers Free 10 ms per HTTP/Cron |
| ADR-016 | **Scheduling**: Cloudflare Cron primary (to verify); GitHub Actions best-effort secondary (default branch, manual dispatch); watchdog on `last_success_at`; no SLA promised | PROPOSED | GitHub: schedules can be delayed/dropped |
| ADR-017 | **Receipt identity**: `lenta:{Id}/{DeliveryDate}` as lookup key; UNIQUE only on payload hash and content fingerprint; conflicts flagged | PROPOSED | Uniqueness of `Id` unverified |
| ADR-018 | **Lenta timestamp parser**: wall-clock MSK despite `Z`, invariant vs `DeliveryDate`, generic parsing forbidden | PROPOSED | VERIFIED source behaviour |
| ADR-019 | **Key separation**: per-runtime keys, envelope to Actions public key, write-only ingest tokens, owner-held backup key, versioned rotation; TLS verification never disabled | PROPOSED | Least privilege |

## 3. Open decisions

| ID | Question | Status |
|---|---|---|
| OPEN-D1 | Hosting | Resolved → ADR-004 |
| OPEN-D2 | Budget | **Resolved**: strict 0 RUB/month (ADR-005b) |
| OPEN-D4 | Re-auth method | Open (Phase 02) |
| OPEN-D5 | Paid AI fallback | Resolved: none |
| OPEN-D8 | Notification channel | Proposed in ADR-012; owner may object |
| OPEN-D10 | Repository | Resolved as owner action OWNER-A2 |
