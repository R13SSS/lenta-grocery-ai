# Lenta Grocery AI — Phase 01 Final Report (consolidated, after Phase 01.1 audit)

| Field | Value |
|---|---|
| Version | 1.2 |
| Date | 2026-11-26 |
| Status | Discovery complete; **awaiting owner acceptance**. No application code exists. |
| Detailed documents | PROJECT_BRIEF.md, TECHNICAL_FEASIBILITY.md, ARCHITECTURE_PROPOSAL.md, RISKS_AND_DECISIONS.md, IMPLEMENTATION_ROADMAP.md, OPEN_QUESTIONS.md, PHASE01_AUDIT_REPORT.md |

## Revision history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-25 | Phase 01 research; Russian VPS + PostgreSQL recommended. |
| 1.1 | 2026-11-25 | Lenta receipt endpoints captured via owner's browser; owner answers → Cloudflare Free + GitHub Actions. |
| 1.2 | 2026-11-26 | Phase 01.1 audit: 13 findings corrected (money type, CPU pipeline, scheduling, AI models, GigaChat eligibility/TLS, receipt identity, timestamps, refunds, retention, repository status, zero-cost scope, key separation). |

## 1. Feasibility verdict

**Feasible, conditional on the Phase 02 gate.** The data the product needs exists and was observed directly. The remaining hard uncertainties are platform-level: whether Lenta's edge (Qrator) accepts requests from free cloud egress (Cloudflare or GitHub runners), how long Lenta sessions live, and whether Workers Free resources suffice in practice.

## 2. Verified evidence (preserved from Phase 01)

**Lenta catalog (official, unauthenticated):** `integration.api.lenta.com` and `mcp.lenta.com/mcp`, documented in `lenta.com/llms.txt`. Store lookup, search and product detail work with `channel=lo` (HTTP 500 with `cc`). Owner's store: `id 46`, alias `ТК10`, HM, nab. Obvodnogo kanala 118 k7. Prices are integers in kopecks; no barcodes. Online prices can differ from paid prices (129.99 ₽ paid vs 154.99 ₽ online for one product).

**Lenta purchase history (owner's session, read-only, 2026-11-25):**
- `GET /api-gateway/v1/purchases?startDate&endDate&operationType=all&limit&offset` → `OrderList[]` (`Id`, `DeliveryDate`, `DeliveryDateTime`, `DeliveryStoreTitle`, `PaySum`, `Saving`, `Loyalty`, …); pagination until empty page; no total count.
- `GET /api-gateway/v1/purchases/details?id=<Id>` → header (`PaySum`, `TotalPrice`, `Saving`, `TotalNds`, …) + `OrderItemList[]` (`Id`, `Name`, `Quantity`, `Price`, `PositionValue`, `FlagWeightGood`, …).
- Requires session cookies **and** SPA headers (`SessionToken`, `Deviceid`, …); cookies alone → HTTP 400.
- 32 receipts / 186 lines analysed: Σ`PositionValue` = `PaySum` (32/32); `TotalPrice − Saving = PaySum` (32/32); line `Id` = catalog product id (4/4 checked); weighed `Quantity` rounded (9/10 lines ≠ Price×Qty) → `PositionValue` authoritative; amounts are rubles as JSON decimals; `DeliveryDateTime` is Moscow wall-clock despite `Z`.
- Not observed: refunds, per-line discounts, fiscal ids, receipts before 2026-09-09.

**Auth (client-code evidence, PROBABLE):** httpOnly `PassportAccessToken`/`PassportRefreshToken` cookies (30-day cookie expiry), refresh flow behind a feature flag, SMS endpoints `authCodeSend`/`authCodeTokenGet`. Server-side TTL UNKNOWN.

**Edge:** Qrator in front of lenta.com; a US datacenter IP got HTTP 200, the Claude desktop browser's egress got 403 → per-IP reputation, not a blanket foreign-IP block.

## 3. Owner constraints (2026-11-25)

- No paid VPS (confirmed). 0 ₽ for all services assumed — **confirmation requested (OPEN-Q6)**.
- No-VPN access desirable, not mandatory.
- Repository may be created by Claude — **attempt failed (HTTP 403)**; now owner action OWNER-A2.

## 4. Recommended architecture (v1.2)

- **Cloudflare Workers Free**: one Worker serving the React PWA and the JSON API (10 ms CPU per request), **Cron Triggers** (primary scheduler; enqueue + watchdog only), **Queues** (one work unit per message; consumer CPU 30 s per docs — to be measured), **D1** (STRICT tables), **KV**, **Workers AI** (interactive recipes, ≤ 8,000 of 10,000 free Neurons/day).
- **GitHub Actions** (private repo): best-effort secondary — Lenta-sync fallback if Qrator blocks Cloudflare, asynchronous GigaChat batch (if eligible), encrypted nightly backups. Never the primary scheduler.
- **Lenta account integration:** direct HTTP with the owner's encrypted tokens; browser only to assist re-authentication.
- **Catalog:** official Integration API, store 46, channel `lo`.
- **Money:** safe-integer kopecks (`number`, `Number.isSafeInteger`), SQLite INTEGER, no BigInt (D1 binding limitation), decimal parsing without float arithmetic.
- **Time:** dedicated `lenta-time` parser (MSK wall-clock, invariant against `DeliveryDate`).
- **Identity:** `lenta:{Id}/{DeliveryDate}` lookup key; uniqueness only on payload hash and content fingerprint; conflicts flagged.
- **Matching:** identifier-first via verified catalog ids.
- **Security:** per-runtime keys, envelope encryption to Actions, write-only ingest tokens, owner-held backup key, versioned rotation, TLS verification never disabled.
- **AI:** Workers AI candidates `@cf/google/gemma-4-26b-a4b-it`, `@cf/zai-org/glm-4.7-flash`, `@cf/openai/gpt-oss-20b` (chosen in Phase 07); GigaChat async only and only if eligible; no paid providers; Groq/Gemini/OpenAI/OpenRouter excluded for regional terms.

Full detail: ARCHITECTURE_PROPOSAL.md.

## 5. Zero-cost controls

No payment method on Cloudflare; Free-plan over-limit behaviour is errors (Workers AI and D1 documented); app-level caps below free quotas; explicit `QUOTA_EXHAUSTED`/`AI_UNAVAILABLE` states; GitHub Actions spending limit $0 to be verified; no paid code paths. Free tiers can change; limits are re-verified at each phase start.

## 6. Top risks

| ID | Risk | Severity |
|---|---|---|
| R7 | Qrator rejects both free egress paths → no free cloud path | High |
| R2 | Short Lenta sessions → frequent SMS re-login | High |
| R21/R23 | CPU limits on Workers Free / Queue consumers | High / Medium |
| R25/R26/R27 | Receipt identity, timestamp format change, refunds | High |
| R24 | GitHub Actions schedule delays/drops | High |
| R19 | Free tiers change | High |

Full register: RISKS_AND_DECISIONS.md.

## 7. Roadmap

02 Integration & platform spike (gate) → 03 Foundation → 04 Receipt ingestion → 05 Expenses/budgets/widget → 06 Catalog/prices/matching/lists → 07 AI recipes → 08 Hardening & release. Phase 02 acceptance: receipts fetched from Cloudflare or Actions with owner tokens; refresh behaviour characterised; CPU targets met (Cron p99 ≤ 3 ms, API p99 ≤ 5 ms, 0 `exceededCpu`); zero-cost controls verified; go/no-go recorded.

## 8. Blockers for starting Phase 02

1. OWNER-A1: free Cloudflare account (no payment method) + scoped API token.
2. OWNER-A2: private repository `lenta-grocery-ai`.
3. OWNER-A3: GitHub billing check.
4. OPEN-Q6 (confirmation) and OPEN-Q5 (card-usage start) — informative, not blocking.
5. Explicit owner authorisation of Phase 02.

## 9. Repository changes

None. Verified 2026-11-26: `lenta-grocery-ai` does not exist; `korzina` untouched (last push before Phase 01 work); `rbx` untouched. Documents are delivered as files and stored in the Claude Project under `docs/discovery/`.
