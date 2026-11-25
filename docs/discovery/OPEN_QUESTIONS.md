# OPEN_QUESTIONS — Lenta Grocery AI

| Field | Value |
|---|---|
| Document status | Version **1.3** (Phase 01.2). Answered items kept, struck through, for traceability. |
| Date | 2026-11-26 |

## Revision history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-25 | Initial list. |
| 1.1 | 2026-11-25 | Owner answers recorded (no-VPN optional, no VPS payment, repo by Claude); TQ1 resolved. |
| 1.2 | 2026-11-26 | OPEN-Q6 (scope of 0 ₽) added; repository moved to owner action (creation failed, 403); GigaChat eligibility, Queue CPU, Actions scheduling, refund and timestamp items added. |
| 1.3 | 2026-11-26 | Phase 01.2: owner confirmed **strict 0 RUB/month for all services** (OPEN-Q6 resolved, ADR-005b ACCEPTED); R2 and Cloudflare Email Sending marked not approved; notifications → Web Push + in-app; account readiness verified (see ENVIRONMENT_READINESS.md). v1.2 preserved in `history/v1.2/`. |

## A. Owner decisions and actions

| ID | Question / action | Why | Default if unanswered |
|---|---|---|---|
| ~~OPEN-Q1~~ | No-VPN access | Answered: desirable, not mandatory | — |
| ~~OPEN-Q2~~ | Pay for a VPS? | Answered: **no** | — |
| ~~OPEN-Q6~~ | Scope of the budget | **Answered 2026-11-26: strict 0 RUB/month for all services** | — |
| OPEN-Q5 | When did you start scanning the Lenta card / using this account? (oldest receipt returned: 2026-09-09) | Distinguishes your history start from a server retention limit | Treat as unknown; sync frequently |
| OPEN-D4 | Re-login preference: (a) SMS code typed into our app; (b) assisted remote browser; (c) paste a token | Phase 02 evidence decides feasibility | (a), fallback (c) |
| OPEN-D8 | Notifications | Proposed (ADR-012): in-app + widget state, optional Web Push; e-mail via Cloudflare Email Sending is not free | In-app + Web Push |
| OPEN-Q3 | Diet, allergies, household size | Phase 07 | Ask then |
| OPEN-Q4 | Include online orders? Other Lenta stores? | Scope | In-store, any store; online orders if they appear |
| ~~OWNER-A1~~ | Cloudflare account | **Done** (verified 2026-11-26: Workers Free, no payment method). Scoped API token still to be created at Phase 02 start (OWNER-A5) | — |
| **OWNER-A5** | At Phase 02 start, create one Cloudflare API token limited to this account with only the permissions the Phase 02 plan lists (Workers Scripts edit, D1 edit, Queues edit, Workers KV edit), and store it as a GitHub Actions secret yourself — never paste it into chat | Least privilege | Phase 02 probes deployed manually by owner instead |
| ~~OWNER-A2~~ | Repository | **Done** (verified 2026-11-26: private, default branch `main`) | — |
| ~~OWNER-A3~~ | GitHub billing | **Verified 2026-11-26**: GitHub Free, $0 budgets with usage blocked for Actions/Packages/Codespaces/Git LFS/AI credits, no payment method shown | — |
| OWNER-A4 (optional) | Try registering GigaChat API (Sber ID) and tell whether Freemium was granted | Eligibility for new clients after 2026-09-01 is UNVERIFIED | Workers AI only |

## B. Technical unknowns (Phase 02 unless noted)

| ID | Unknown | Resolution |
|---|---|---|
| ~~TQ1~~ | Receipt list/detail endpoints | Resolved 2026-11-25 |
| TQ1b | Refund representation | Evidence procedure in Phase 04 (IMPLEMENTATION_ROADMAP) |
| TQ2 | Login endpoints, token TTL, refresh, binding to device/IP | Owner-assisted observation |
| TQ3 | Qrator acceptance of Cloudflare and GitHub-runner egress | Probes |
| TQ4 | CAPTCHA on SMS step from datacenter IPs | Re-auth trial |
| TQ5 | Owner-network reachability of a Worker URL without VPN | Informational test |
| TQ6 | Lenta terms of use | Locate and summarise |
| TQ7 | Online `lo` price vs in-store paid price | Compare over time (Phase 06) |
| TQ8 | Russian quality / JSON reliability of Workers AI candidates and GigaChat | Phase 07 evaluation |
| TQ10 | GigaChat reachability from GitHub runners with verified TLS | Probe |
| TQ11 | Actual Queue consumer CPU limit on Workers Free (docs: 30 s default, "applies to Free and Paid") | Measure |
| TQ12 | Observed delay/drop rate of GitHub Actions schedules and `workflow_dispatch` latency for this repo | Measure |
| TQ13 | Global uniqueness of Lenta `Id` across shifts/years | Long-term monitoring (Phase 04+) |
| TQ14 | Whether Lenta history is retention-limited (~3 months?) | OPEN-Q5 + periodic re-query |
| TQ15 | Behaviour when Queues Free operations (10,000/day) are exceeded | Docs/measure |
| TQ16 | Does the $0 Actions budget ("Usage blocked") still allow included minutes in the private repo? | First Phase 02 step (R31) |
| TQ17 | Web Push delivery reliability in Russia | Phase 04 |
