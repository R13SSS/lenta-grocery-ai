# OPEN_QUESTIONS — Lenta Grocery AI

| Field | Value |
|---|---|
| Document status | Version **1.2** (Phase 01.1 audit). Answered items kept, struck through, for traceability. |
| Date | 2026-11-26 |

## Revision history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-25 | Initial list. |
| 1.1 | 2026-11-25 | Owner answers recorded (no-VPN optional, no VPS payment, repo by Claude); TQ1 resolved. |
| 1.2 | 2026-11-26 | OPEN-Q6 (scope of 0 ₽) added; repository moved to owner action (creation failed, 403); GigaChat eligibility, Queue CPU, Actions scheduling, refund and timestamp items added. |

## A. Owner decisions and actions

| ID | Question / action | Why | Default if unanswered |
|---|---|---|---|
| ~~OPEN-Q1~~ | No-VPN access | Answered: desirable, not mandatory | — |
| ~~OPEN-Q2~~ | Pay for a VPS? | Answered: **no** | — |
| **OPEN-Q6** | Does "no" also mean **0 ₽ for every service** (Cloudflare, GitHub, AI, domain), or only no VPS? | Your answer was about the VPS; the design assumes 0 ₽ overall | Assume 0 ₽ overall |
| OPEN-Q5 | When did you start scanning the Lenta card / using this account? (oldest receipt returned: 2026-09-09) | Distinguishes your history start from a server retention limit | Treat as unknown; sync frequently |
| OPEN-D4 | Re-login preference: (a) SMS code typed into our app; (b) assisted remote browser; (c) paste a token | Phase 02 evidence decides feasibility | (a), fallback (c) |
| OPEN-D8 | Notifications: Web Push, e-mail, Telegram (restricted in Russia), in-app only | Phase 04 | In-app + e-mail |
| OPEN-Q3 | Diet, allergies, household size | Phase 07 | Ask then |
| OPEN-Q4 | Include online orders? Other Lenta stores? | Scope | In-store, any store; online orders if they appear |
| **OWNER-A1** | Create a free Cloudflare account **without adding a payment method**; later create a scoped API token | Claude cannot create accounts | Phase 02 blocked |
| **OWNER-A2** | Create an empty **private** GitHub repo `lenta-grocery-ai` with a README (the GitHub integration got HTTP 403 when Claude tried) | Claude will push docs to `research/phase-01-discovery` | Docs stay as files + Claude Project |
| OWNER-A3 | Check GitHub billing: Actions spending limit $0, no payment method | Zero-cost guarantee | Phase 02 checklist |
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
