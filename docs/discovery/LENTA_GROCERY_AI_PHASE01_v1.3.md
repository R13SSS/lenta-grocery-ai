# Lenta Grocery AI — Phase 01 Consolidated Report v1.3

| Field | Value |
|---|---|
| Version | **1.3** (Phase 01.2 — zero-cost finalisation and environment readiness) |
| Date | 2026-11-26 |
| Status | Discovery complete; awaiting owner acceptance. **No application code exists.** |
| Previous version | `LENTA_GROCERY_AI_PHASE01_FINAL.md` (v1.2) — preserved unchanged; also in `history/v1.2/` |
| Companion documents | PROJECT_BRIEF, TECHNICAL_FEASIBILITY, ARCHITECTURE_PROPOSAL, RISKS_AND_DECISIONS, IMPLEMENTATION_ROADMAP, OPEN_QUESTIONS (all v1.3); PHASE01_AUDIT_REPORT (v1.2); COST_AND_QUOTA_MATRIX, ENVIRONMENT_READINESS, GITHUB_READINESS, CLOUDFLARE_READINESS, PHASE02_ENTRY_GATE (new, v1.3) |

Evidence labels: **VERIFIED** (directly observed), **DOCUMENTED** (official docs), **PROBABLE** (strong indirect evidence), **UNKNOWN**, **BLOCKED**.

## Revision history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-25 | Initial discovery; Russian VPS + PostgreSQL. |
| 1.1 | 2026-11-25 | Lenta receipt endpoints captured; Cloudflare Free + GitHub Actions. |
| 1.2 | 2026-11-26 | Phase 01.1 audit, 13 corrections. |
| 1.3 | 2026-11-26 | Owner confirmed **strict 0 RUB/month for all services**: OPEN-Q6 resolved, ADR-005b ACCEPTED, every component classified (approved / verify / not approved), R2 and Cloudflare Email Sending rejected, notifications defined (in-app + widget + optional Web Push), GitHub and Cloudflare accounts inspected and verified, documentation pushed to a dedicated branch. |

## 1. Binding constraint

**STRICT MAXIMUM TOTAL BUDGET: 0 RUB PER MONTH** — hosting, compute, databases, storage, queues, schedulers, AI, external APIs, domains, certificates, notifications, backups, logs, monitoring, CI/CD and any optional feature (owner, 2026-11-26; ADR-005b ACCEPTED). Prohibited: payment methods, paid plans/features, trials (including convertible free trials), promotional credits as a basis, automatic upgrades, paid overages, paid fallback providers. Quota exhaustion → controlled unavailable/degraded state. If a critical requirement cannot be met at 0 RUB, it is reported as a blocker with a reduced-scope alternative.

## 2. Verified evidence (unchanged from v1.2)

- **Lenta catalog** (official, unauthenticated): `integration.api.lenta.com`, `mcp.lenta.com/mcp`; store `id 46` / `ТК10`; prices in kopecks; `channel=lo` works, `cc` returns 500; no barcodes — VERIFIED.
- **Lenta purchase history** (owner's session, 2026-11-25): `GET /api-gateway/v1/purchases` and `GET /api-gateway/v1/purchases/details?id=…`; SPA headers + cookies required; 32/32 receipts reconcile (Σ`PositionValue` = `PaySum`; `TotalPrice − Saving = PaySum`); line `Id` = catalog product id (4/4); weighed quantities rounded; rubles as JSON decimals; `DeliveryDateTime` = Moscow wall-clock despite `Z` — VERIFIED.
- **Not established:** refund representation (UNKNOWN), global uniqueness of receipt `Id` (UNKNOWN), history retention vs. account start (oldest 2026-09-09, UNKNOWN), token TTL/refresh (PROBABLE refresh flow, TTL UNKNOWN), Qrator acceptance of Cloudflare/GitHub egress (UNKNOWN).

## 3. Architecture (v1.3, unchanged in structure)

Cloudflare Workers Free (API + SPA, 10 ms CPU), Cron Triggers (enqueue + watchdog), Queues (one work unit per message), D1 (STRICT tables, safe-integer kopecks, no BigInt), KV (small snapshots), Workers AI (interactive, ≤ 8,000 of 10,000 Neurons/day); GitHub Actions best-effort secondary (sync fallback, optional GigaChat batch, encrypted backups); dedicated Lenta timestamp parser; composite receipt identity with content fingerprints; identifier-first matching; per-runtime keys; TLS verification never disabled. Details: ARCHITECTURE_PROPOSAL.md v1.3.

**v1.3 changes:** R2 not used (backups go to a private backup branch); Cloudflare Email Sending not used; notifications = in-app banner + widget state + optional Web Push; no custom domain (existing `*.workers.dev` subdomain).

## 4. Component classification under 0 RUB

| Component | Classification | Basis |
|---|---|---|
| Workers (API/SPA), Cron Triggers, D1, KV, Workers AI, Workers Logs | **Viable on free tier** | DOCUMENTED limits; VERIFIED Free plan, no payment method |
| Queues | **Viable — requires verification** of consumer CPU and over-limit behaviour | DOCUMENTED availability on Free; VERIFIED shown in dashboard (0 / 10,000) |
| Browser Run | **Viable — only if needed** (re-auth assistance) | DOCUMENTED 10 min/day |
| GitHub Actions | **Viable — requires verification** that the $0 budget permits included minutes | VERIFIED $0 budgets; TQ16 UNKNOWN |
| GigaChat Freemium | **Requires verification** (eligibility UNKNOWN) — optional | DOCUMENTED tariff page |
| Web Push | **Viable — delivery from Russia requires verification** | DOCUMENTED (WebKit) |
| R2 | **Not viable** (subscription with paid overage) | VERIFIED dashboard |
| Cloudflare Email Sending, Containers, Workers Paid | **Not viable** (paid) | VERIFIED plans page |
| Custom domain, paid VPS, paid AI (DeepSeek, Yandex, Workers AI paid-only models), Groq/Gemini/OpenAI/OpenRouter | **Not viable / excluded** | Cost or regional terms |

Hard caps and fail-closed states: COST_AND_QUOTA_MATRIX.md.

## 5. Environment readiness (2026-11-26)

| Item | Status |
|---|---|
| GitHub repo `R13SSS/lenta-grocery-ai` | VERIFIED private, default branch `main` |
| GitHub plan / payment / budgets | VERIFIED GitHub Free, no payment method shown, $0 budgets "Usage blocked" (Actions, Packages, Codespaces, Git LFS, AI credits) |
| Cloudflare plan / payment / resources | VERIFIED Workers Free only, "No payment method on file", no Workers/D1/KV/Queues/R2 |
| `workers.dev` subdomain | VERIFIED already configured (unchanged) |
| Changes to accounts | None |
| Repository changes | Documentation branch `docs/phase-01-finalization` only |

Details: ENVIRONMENT_READINESS.md, GITHUB_READINESS.md, CLOUDFLARE_READINESS.md.

## 6. Decisions changed in v1.3

| ID | Change |
|---|---|
| ADR-005b | PROPOSED → **ACCEPTED**: strict 0 RUB/month for all services |
| ADR-012 | OPEN → PROPOSED: in-app + widget + optional Web Push |
| OPEN-Q6, OWNER-A1, OWNER-A2, OWNER-A3 | Resolved |
| New | OWNER-A5 (scoped Cloudflare token at Phase 02 start), TQ16 ($0 Actions budget vs included minutes), TQ17 (Web Push from Russia), R31, R32 |

## 7. Remaining risks (unchanged unless noted)

R7 (Qrator vs free egress) — High; R2 (token lifetime) — High; R21/R23 (CPU) — High/Medium; R24 (Actions scheduling) — High; R25–R27 (identity, timestamp change, refunds) — High; R19 (free tiers change) — High; **R31** ($0 Actions budget) — Medium; **R32** (Web Push delivery) — Medium. Full register: RISKS_AND_DECISIONS.md.

## 8. Phase 02 entry

Verdict: **READY WITH BLOCKERS** — all verifiable platform preconditions met; remaining items are owner decisions/consents (acceptance, authorisation, Lenta-token consent), a least-privilege token deferred to Phase 02 start, and the Actions included-minutes check that is itself the first Phase 02 step. See PHASE02_ENTRY_GATE.md.
