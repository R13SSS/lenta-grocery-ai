# IMPLEMENTATION_ROADMAP — Lenta Grocery AI

| Field | Value |
|---|---|
| Document status | Version **1.3** (Phase 01.2). Each phase starts only after explicit owner authorisation. |
| Date | 2026-11-26 |
| Phases | 01 Discovery (+ 01.1 audit) → 02 … 08 |

## Revision history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-25 | Initial roadmap (VPS-based). |
| 1.1 | 2026-11-25 | Receipt endpoints captured; hosting switched to Cloudflare Free + GitHub Actions. |
| 1.2 | 2026-11-26 | Audit: Phase 02 gains CPU measurement, Queue-consumer limit check, Actions scheduling check, GigaChat eligibility check; workflows on default branch; refund-evidence procedure; timestamp/identity/money tests; zero-cost verification; repository as owner action. |
| 1.3 | 2026-11-26 | Phase 01.2: owner confirmed **strict 0 RUB/month for all services** (OPEN-Q6 resolved, ADR-005b ACCEPTED); R2 and Cloudflare Email Sending marked not approved; notifications → Web Push + in-app; account readiness verified (see ENVIRONMENT_READINESS.md). v1.2 preserved in `history/v1.2/`. |

```mermaid
flowchart LR
  P1["01 Discovery + 01.1 audit"] --> P2["02 Integration & platform spike (gate)"]
  P2 --> P3["03 Foundation"]
  P3 --> P4["04 Receipt ingestion"]
  P4 --> P5["05 Expenses, budgets, widget"]
  P4 --> P6["06 Catalog, prices, matching, lists, pantry"]
  P5 --> P8["08 Hardening & release"]
  P6 --> P7["07 AI recipes"]
  P7 --> P8
```

---

## Phase 02 — Integration & platform spike (decision gate)

**Objectives:** replace remaining UNKNOWNs with measurements before any product code.

**Dependencies:** see PHASE02_ENTRY_GATE.md. Accounts, repository and zero-spend settings were verified on 2026-11-26; remaining: scoped Cloudflare API token (OWNER-A5), Actions included-minutes check (TQ16), owner consent and presence for Lenta token use and one login observation, optional GigaChat registration.

**Deliverables:**
- `LENTA_ACCOUNT_API.md`: list/detail (already captured), plus login, refresh, origin of required headers, server-side behaviour, error responses.
- Reachability matrix: Lenta account API from **Cloudflare Worker/Queue consumer egress** and from **GitHub Actions runners**; owner-network reachability of a test Worker URL (informational).
- **CPU measurements** (Workers analytics `cpuTime`): Cron handler, a minimal HTTP route, Queue consumer running `FETCH_DETAIL` and `PARSE_RECEIPT` on real fixtures — confirms or refutes the documented 30 s consumer CPU on Free.
- GitHub Actions check: `workflow_dispatch` from the Worker; observed latency of 10 dispatches; one scheduled workflow on the default branch for a week (delay log).
- GigaChat check: registration outcome (Freemium granted or not), OAuth + one completion from an Actions runner with TLS verification on (CA via `NODE_EXTRA_CA_CERTS`, fingerprint-pinned).
- Token-lifetime log (multi-day); Lenta terms-of-use summary; updated RISKS_AND_DECISIONS.

**Tasks:** throwaway probe Worker and probe workflow (not production code); owner tokens used only with consent and only via encrypted secrets.

**Tests:** recorded probe outputs; fixture schema validation.

**Acceptance criteria:**
1. Receipt list + detail fetched at least once from Cloudflare **or** GitHub Actions with owner tokens.
2. Refresh behaviour characterised (TTL estimate, whether SMS is needed).
3. CPU: Cron p99 ≤ 3 ms, minimal route p99 ≤ 5 ms, consumer per unit p99 ≤ 50 % of the measured limit; 0 `exceededCpu`.
4. Zero-cost controls verified in both accounts (no payment methods, $0 limits).
5. Go/no-go recorded; no-go (R7) escalated to owner.

**Risks:** R1, R2, R3, R5, R7, R8, R21, R23, R24.

---

## Phase 03 — Foundation

**Objectives:** production skeleton with the money and time core; no features.

**Deliverables:** monorepo per ARCHITECTURE_PROPOSAL §3; TypeScript strict; lint (incl. bans: `Date.parse`/`new Date(str)` on Lenta strings, float ops on money, TLS-bypass flags); CI (typecheck, tests, secret scan, bundle size, workflows only on default branch); Wrangler config (Free); D1 STRICT-table migrations; `money` and `lenta-time` packages; `infra-crypto` with key versions; owner auth (passkeys or Cloudflare Access); `ARCHITECTURE.md`, `DATABASE_SCHEMA.md`, `TESTING_STRATEGY.md`, `DEPLOYMENT_GUIDE.md`, `PROJECT_STATUS.md`.

**Tests:**
- Money: property tests (associativity of `sum`, safe-integer enforcement, overflow → throw, domain bound), decimal parsing table (`599.99`→59999, `175.2`→17520, `0.1`→10, `1e21` reject, `1.234` reject, `-0.01`→-1), serialization round-trip.
- `lenta-time`: the full table in ARCHITECTURE_PROPOSAL §7.3 (incl. 2026-11-30 23:59:59 and 2026-12-01 00:00:00 boundaries and invariant failure).
- D1: migration tests on local D1 (workerd/Miniflare); STRICT type rejection; `SUM` on INTEGER only.
- Crypto: encrypt/decrypt, key rotation (`v1`→`v2` re-encryption), envelope to Actions key.
- Log redaction; auth flows.

**Acceptance:** CI green; deploy to Cloudflare Free from CI; owner can log in; secret scan clean; no payment method on either account.

---

## Phase 04 — Receipt ingestion

**Deliverables:** CPU-bounded pipeline (ADR-015): Cron enqueue + watchdog, Queue consumer units `LIST_PAGE`, `FETCH_DETAIL`, `PARSE_RECEIPT`, `REFRESH_SUMMARY`; leases/retries; integration state machine; re-auth flow (OPEN-D4); notifications (OPEN-D8); composite identity + fingerprints (ADR-017); reconciliation; receipts UI; Actions sync fallback via `/internal/ingest` with envelope credentials (ADR-019); `API_SPECIFICATION.md`.

**Tests:** parser on real fixtures (pieces, weighed, multi-store); identity: identical re-import no-op, same key/different content → CONFLICT; reconciliation edge cases; timestamp invariant; idempotency under duplicate Queue delivery and lease expiry; 401 → refresh → REAUTH_REQUIRED; 403/429 → BLOCKED_BY_EDGE; watchdog triggers at 6 h/24 h staleness; CPU metrics per unit.

**Refund evidence procedure:** when the owner makes or receives a refund, capture list + detail payloads (redacted) within the visible history window, add fixtures, write an ADR for refund representation, then implement. Until then unknown/negative structures → `PARSE_FAILED` and excluded from totals.

**Acceptance:** 14-day run with the PC off: every in-store purchase imported or explicitly flagged; 0 duplicates; 0 `exceededCpu`; measured purchase→import delay distribution reported (no SLA claimed); re-auth exercised once.

**Risks:** R2, R3, R4, R21, R24, R25, R26, R27.

---

## Phase 05 — Expenses, budgets, widget

**Deliverables:** `month_summaries` maintenance; budgets; ledger adjustments; deterministic forecast v1; widget tokens; `GET /api/widget/v1/summary`; Scriptable script + setup guide.

**Tests:** month boundaries via `lenta-time`; TZ change recompute; forecast determinism; widget scope/revocation/rate limit; on-device smoke test.

**Acceptance:** analytics equal hand-computed totals for a sample month to the kopeck; widget shows `lastSuccessfulSyncAt`.

---

## Phase 06 — Catalog, prices, matching, lists, pantry

**Deliverables:** Integration API adapter (store 46, `lo`); `CATALOG_PRICE` units; identifier-first matching + review queue; price-history views; shopping lists (merge, unit conversion, package rounding up, pantry); estimates with provenance and completeness.

**Tests:** zero wrong auto-confirmations on labelled data; rounding/conversion; estimator never fabricates prices (property test); catalog contract tests.

---

## Phase 07 — AI recipes

**Dependencies:** Workers AI catalog re-check; optional GigaChat eligibility.

**Deliverables:** `integration-ai` with Workers AI adapter (interactive) and GigaChat batch adapter (Actions, async `ai_jobs`), null adapter; Neuron budget cap (8,000/day) → `AI_UNAVAILABLE`; prompt templates versioned; Zod schemas; swipe UI; preference profile.

**Tests:** malformed output rejection; quota-exhausted state; provider outage (core unaffected); Russian prompt regression suite across the 3 candidate models; excluded-ingredient constraints never violated.

**Acceptance:** with AI disabled all prior tests pass; chosen model ≥ 90 % schema + constraint pass rate; batch path never presented as instant.

---

## Phase 08 — Hardening & release

**Deliverables:** backup/restore drill (D1 export decrypted with owner key into a fresh D1); key-rotation drill; monitoring (sync staleness, quota usage, CPU outcomes); security review (OWASP ASVS L1 subset); dependency audit; final docs.

**Acceptance:** restore and rotation drills succeed; all earlier acceptance criteria still pass; known limitations documented.
