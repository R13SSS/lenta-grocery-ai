# PHASE01_AUDIT_REPORT — Lenta Grocery AI (Phase 01.1)

| Field | Value |
|---|---|
| Audit date | 2026-11-26 |
| Scope | Phase 01 report and the six discovery documents (v1.1, 2026-11-25) |
| Method | Re-verification against official documentation (accessed 2026-11-26), GitHub repository listing, re-reading of Phase 01 evidence; no new access to the owner's Lenta account; no implementation |
| Result | 13 findings (4 High, 6 Medium, 3 Low). All corrected in documents v1.2. Verified Lenta evidence preserved unchanged. |

Severity: **High** = would cause wrong money, data loss, guaranteed runtime failure or a false status claim; **Medium** = wrong assumption likely to cause rework or reliability problems; **Low** = inaccuracy without functional impact.

## 1. Findings and corrections

### F1 — Money type incompatible with D1 binding (High)
- **Finding:** v1.1 described money as `bigint` kopecks. The D1 Workers binding documentation states that D1 supports 64-bit `INTEGER` internally but BigInts are not yet supported in the API; integers come back as `Number`, safe up to `Number.MAX_SAFE_INTEGER`.
- **Correction (ADR-002 rev.):** kopecks as JS `number` with mandatory `Number.isSafeInteger` at every boundary; SQLite `INTEGER` in STRICT tables; domain `CHECK` bound ±10¹¹ kopecks; arithmetic only via `money` helpers that re-check; `SUM()` only on INTEGER (SQLite errors on overflow), `TOTAL()`/`AVG()` banned for money; JSON serialization as integer kopecks plus formatted string. Lenta's rubles (`599.99`) converted from `String(value)` by digit concatenation, rejecting > 2 decimals/exponents; no `Math.round(x*100)`.
- **Docs:** ARCHITECTURE §5.1, §7.1; RISKS ADR-002; FEASIBILITY §5, §7; ROADMAP Phase 03 tests.

### F2 — Receipt processing would not fit Workers Free CPU (High)
- **Finding:** v1.1 assumed "≤ 5 receipts per Cron run". Workers Free allows 10 ms CPU per HTTP request and per Cron Trigger; parsing, hashing and crypto count; persistent overruns end with Error 1102. Five receipts per run is unproven.
- **Correction (ADR-015):** Cron only enqueues and runs a watchdog; all work runs as **one work unit per Cloudflare Queues message** (`LIST_PAGE`, `FETCH_DETAIL`, `PARSE_RECEIPT`, `REFRESH_SUMMARY`, `CATALOG_PRICE`, `TOKEN_REFRESH`) with idempotency keys, leases, back-off, resumable cursors and idempotent writes. Queues is available on Free (10,000 ops/day); its limits page gives consumers 30 s CPU by default and states the limits apply to Free and Paid — **to be measured in Phase 02** before relying on it. HTTP handlers read precomputed summaries. Measurable CPU targets added (Cron p99 ≤ 3 ms, API p99 ≤ 5 ms, 0 `exceededCpu`). Escalation: any unit type that does not fit moves to GitHub Actions and posts results via a write-only `/internal/ingest`.
- **Docs:** ARCHITECTURE §2, §4; RISKS R21, R23, ADR-015; ROADMAP Phase 02/04.

### F3 — GitHub Actions treated too much like a scheduler (Medium)
- **Finding:** GitHub documents that scheduled runs can be delayed under high load and some queued jobs may be dropped; scheduled workflows run only on the default branch; `workflow_dispatch` also requires the workflow on the default branch.
- **Correction (ADR-016):** Cloudflare Cron is the primary scheduler (to verify in Phase 02); Actions is best-effort secondary, triggered mainly by `workflow_dispatch`; watchdog on `last_success_at` (6 h → immediate re-enqueue, 24 h → notify + Actions dispatch if Cloudflare path is blocked); UI/widget show last successful sync; no SLA promised; product goal reworded to "measured delay distribution". All workflows to live on `main`.
- **Docs:** ARCHITECTURE §4.3; FEASIBILITY §3.3; BRIEF §7; ROADMAP Phase 02/04.

### F4 — Deprecated Workers AI model recommended (Medium)
- **Finding:** `@cf/nvidia/nemotron-3-120b-a12b` was in the 2026-11-05 deprecation list effective 2026-11-20 (HTTP 410 afterwards), yet appeared in the 2026-11-25 recommendation.
- **Correction (ADR-007):** removed. Current candidates, verified on model pages and the pricing page (updated 2026-11-18): `@cf/google/gemma-4-26b-a4b-it`, `@cf/zai-org/glm-4.7-flash`, `@cf/openai/gpt-oss-20b` — none deprecated or marked Paid-only. `@cf/deepseek-ai/deepseek-v4.1-flash-1017` excluded (requires paid billing). Free allocation 10,000 Neurons/day confirmed; on Workers Free, operations fail with an error when exceeded → treated as hard ceiling; app cap 8,000/day → `AI_UNAVAILABLE` state. Model ids are configuration, re-checked at each phase start (R28). Rough capacity: a recipe of ~1,500 input + ~800 output tokens costs ≈ 35 Neurons on Gemma 4 26B → ~220 recipes/day within the app cap (estimate, to be measured).
- **Docs:** ARCHITECTURE §9; FEASIBILITY §4; RISKS ADR-007, R28.

### F5 — GigaChat Freemium eligibility and allowance overstated (Medium)
- **Finding:** (a) v1.0 split 365 M tokens as 250/40/25 M, omitting the 50 M Ultra allowance (sum was inconsistent). (b) The tariff page (updated 2026-10-07) says that from 2026-09-01 new clients, or clients who never bought packages, pay via cloud.ru; it does not state that they receive Freemium. Eligibility of a new registration is therefore UNVERIFIED.
- **Correction:** split corrected (250 Lite + 40 Pro + 25 Max + 50 Ultra); eligibility UNVERIFIED (OWNER-A4, R8); AI design works without GigaChat.
- **Docs:** FEASIBILITY §4; ARCHITECTURE §9; RISKS R8; OPEN_QUESTIONS.

### F6 — GigaChat TLS and execution model under-specified (Medium)
- **Finding:** Need explicit statement that TLS verification is never disabled, how the CA is installed, and that an Actions batch job is not a synchronous API.
- **Correction:** Sber documents application-level CA bundles and OS trust-store installation, with the certificate from gosuslugi.ru/crt, and does not present disabling verification as an option. Design: public CA PEM committed with recorded SHA-256 fingerprint; Actions job verifies fingerprint and uses `NODE_EXTRA_CA_CERTS` (adds to default roots) or `update-ca-certificates`; `NODE_TLS_REJECT_UNAUTHORIZED=0`, `rejectUnauthorized:false`, `verify_ssl_certs=False` banned via CI. GigaChat use is **asynchronous** (`ai_jobs`, minutes, no SLA); interactive AI uses Workers AI only.
- **Docs:** ARCHITECTURE §8.4, §9; FEASIBILITY §4; ROADMAP Phase 02/07.

### F7 — Unverified receipt uniqueness constraint (High)
- **Finding:** v1.1 proposed `UNIQUE(user_id, provider, external_receipt_id)` on the list `Id` (`10/45/245/307`), whose global uniqueness was never established (32 receipts, 2.5 months; counters may reset).
- **Correction (ADR-017):** lookup identity `lenta:{Id}/{DeliveryDate}` (the form Lenta uses in URLs and the feedback API); **UNIQUE only on raw payload SHA-256 and a content fingerprint**; same identity with different content → stored as new raw version, receipt `identity_status = CONFLICT`, excluded from totals until owner review; long-term collision monitoring (TQ13).
- **Docs:** ARCHITECTURE §5.2–5.3; RISKS R25, ADR-017.

### F8 — Timestamp handling not specified as a dedicated parser (Medium)
- **Finding:** VERIFIED: `DeliveryDateTime` ends in `Z` but is Moscow wall-clock time. v1.1 only said "parse as Europe/Moscow".
- **Correction (ADR-018):** dedicated `lenta-time` parser: strict regex, wall-clock in IANA `Europe/Moscow`, conversion to UTC, invariant `date(DeliveryDateTime) == DeliveryDate` (detects silent fixes by Lenta), original string kept, generic `Date.parse` banned; test table incl. 2026-11-30 23:59:59 / 2026-12-01 00:00:00 month boundary and UI reconciliation fixture.
- **Docs:** ARCHITECTURE §7.3; ROADMAP Phase 03/04; RISKS R26.

### F9 — Refund support implied (Medium)
- **Finding:** v1.1 data model listed `REFUND` documents and "negative effect on the month", although no refund was ever observed.
- **Correction:** refund ingestion marked **pending evidence**; `document_type` reserved; unknown or negative payloads fail closed (`PARSE_FAILED`, excluded, alert); evidence-capture procedure defined in Phase 04 roadmap.
- **Docs:** ARCHITECTURE §7.2; FEASIBILITY §7; ROADMAP Phase 04; RISKS R27.

### F10 — History retention conclusion too strong (Low)
- **Finding:** v1.1 risk text leaned towards "limited history window".
- **Correction:** stated neutrally: oldest receipt returned is 2026-09-09; cause UNKNOWN (account history start vs retention); OPEN-Q5, TQ14.
- **Docs:** FEASIBILITY §2.3; RISKS R20; OPEN_QUESTIONS.

### F11 — False repository status (High)
- **Finding:** ADR-013 (v1.1) recorded "repository created by Claude — ACCEPTED", while creation actually failed with HTTP 403 and FEASIBILITY §1 said no repo exists.
- **Verification 2026-11-26:** repositories visible to the integration: `R13SSS/korzina` (public, last push 2026-11-25T17:18:52Z — before Phase 01 work began, untouched) and `R13SSS/rbx` (private). **`lenta-grocery-ai` does not exist; no research branch exists.**
- **Correction:** ADR-013 rewritten: owner creates the private repo (OWNER-A2); Claude then pushes docs to `research/phase-01-discovery`. No repository was modified in Phase 01/01.1.
- **Docs:** RISKS ADR-013, R30; FEASIBILITY §1; OPEN_QUESTIONS.

### F12 — Zero-cost scope ambiguous and controls implicit (Low)
- **Finding:** The owner answered "no" to paying for a VPS; v1.1 generalised this to "0 ₽ for everything, ACCEPTED".
- **Correction:** ADR-005a (no paid VPS) ACCEPTED; ADR-005b (0 ₽ overall) PROPOSED pending OPEN-Q6. Controls documented (ARCHITECTURE §10): no payment method on Cloudflare; Free-plan over-limit behaviour = errors (Workers AI, D1 DOCUMENTED); app-level quota caps; GitHub Actions spending limit $0 to be verified by owner; no paid AI code path; explicit `QUOTA_EXHAUSTED` states; free tiers not promised to be permanent (R19).

### F13 — Duplicated master key and missing rotation (Low)
- **Finding:** v1.1 put the same master encryption key in Cloudflare and GitHub Actions and gave Actions a D1 API token.
- **Correction (ADR-019):** per-runtime keys: `K_VAULT` only in Cloudflare; Actions gets single-run credential envelopes encrypted to its own public key and returns rotated tokens encrypted to the Worker's public key; Actions writes only through write-only `/internal/*` tokens; backup job gets a D1 read token and encrypts exports to an owner-held key; versioned rotation procedure with `DECRYPT_ONLY` phase and re-encryption work units; rotation drill in Phase 08.

## 2. Consistency review (cross-document)

| Topic | Status after v1.2 |
|---|---|
| Deployment | Cloudflare Free (Worker, Cron, Queues, D1, KV, Workers AI) + Actions secondary — identical in FEASIBILITY §0/§3.2, ARCHITECTURE §2, RISKS ADR-004, ROADMAP |
| Data model / money | Safe-integer `number` everywhere; no remaining `bigint` statements except struck-through history |
| Scheduling | Cron primary, Actions best-effort, watchdog — ARCHITECTURE §4.3, FEASIBILITY §3.3, ADR-016 |
| AI | Workers AI interactive, GigaChat async if eligible, no paid — ARCHITECTURE §9, FEASIBILITY §4, ADR-007 |
| Authentication | Passkeys or Cloudflare Access (Phase 03); no Argon2 under 10 ms CPU — ARCHITECTURE §6 |
| Secrets | ADR-019 / ARCHITECTURE §8 only; earlier shared-key text replaced |
| Backups | D1 Time Travel 7 days + nightly encrypted export via Actions (read-only token) — ARCHITECTURE §2/§8, ROADMAP Phase 08 |
| Reliability | No SLA; measured delays; quota states — BRIEF §7, ARCHITECTURE §4.3/§10 |
| Repository | Not created; owner action — FEASIBILITY §1, ADR-013, OPEN_QUESTIONS |

Superseded v1.0 content (VPS, PostgreSQL) remains visible as struck-through or "superseded" entries for traceability.

## 3. Remaining unknowns (blocking or important)

| ID | Unknown | Blocks |
|---|---|---|
| TQ3 / R7 | Qrator acceptance of Cloudflare and GitHub-runner egress | **Phase 02 gate** |
| TQ2 / R2 | Lenta login/refresh behaviour and token TTL | Phase 02 gate |
| TQ11 / R23 | Real Queue consumer CPU on Free | Phase 02 gate |
| TQ12 | Actions dispatch/schedule latency for this repo | Phase 04 design tuning |
| OWNER-A4 / R8 | GigaChat eligibility | Phase 07 only |
| TQ1b / R27 | Refund representation | Refund handling only |
| TQ13 | `Id` uniqueness | Policy revisit only |
| TQ14 / OPEN-Q5 | History retention | Sync-frequency tuning |
| OPEN-Q6 | Scope of 0 ₽ | Confirmation only |
| OWNER-A1/A2/A3 | Cloudflare account, repo, billing checks | Phase 02 start |

## 4. Acceptance criteria check (Phase 01.1 brief §14)

| Criterion | Met |
|---|---|
| D1 money representation compatible with its API | Yes (F1) |
| Workers CPU constraints reflected | Yes (F2) — real limits still to be measured |
| GitHub Actions not a guaranteed scheduler | Yes (F3) |
| AI model identifiers current | Yes as of 2026-11-26 (F4) |
| GigaChat eligibility and TLS accurate | Yes (F5, F6) |
| Receipt uniqueness addressed | Yes (F7) |
| Timestamp semantics defined | Yes (F8) |
| Refund and retention uncertainties visible | Yes (F9, F10) |
| Repository status verified | Yes (F11) |
| Zero-cost constraints accurate | Yes, with OPEN-Q6 (F12) |
| Six documents internally consistent | Yes (§2) |

## Sources (accessed 2026-11-26)

- D1 Workers Binding API (types, BigInt): https://developers.cloudflare.com/d1/worker-api/ ; prepared statements: https://developers.cloudflare.com/d1/worker-api/prepared-statements/
- Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Queues pricing / limits: https://developers.cloudflare.com/queues/platform/pricing/ ; https://developers.cloudflare.com/queues/platform/limits/
- D1 pricing and Free enforcement: https://developers.cloudflare.com/d1/platform/pricing/ ; https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/
- GitHub Actions events: https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- Workers AI deprecations: https://developers.cloudflare.com/changelog/post/2026-11-05-planned-model-deprecations/ ; pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/ ; models: https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/ , https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/
- GigaChat tariffs: https://developers.sber.ru/docs/ru/gigachat/tariffs/individual-tariffs ; certificates: https://developers.sber.ru/docs/ru/gigachat/certificates
- GitHub repository listing via the session's GitHub integration (2026-11-26)
