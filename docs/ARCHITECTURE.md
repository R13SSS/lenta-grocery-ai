# ARCHITECTURE — Lenta Grocery AI

| Field | Value |
|---|---|
| Version | 0.4 (Phase 04 Receipt ingestion) |
| Date | 2026-11-26 |
| Basis | `docs/discovery/ARCHITECTURE_PROPOSAL.md` v1.3 + Phase 02 evidence (`docs/phase02/`) |
| Budget | Strict 0 RUB/month (ADR-005b) |

## 1. System overview

```mermaid
flowchart LR
  subgraph Phone["Owner's iPhone"]
    S["Scriptable sync script<br/>(hidden WebView on lenta.com)"]
    SH["Shortcuts automation<br/>(daily)"]
    UI["Browser / PWA"]
  end
  subgraph CF["Cloudflare Workers Free"]
    W["Worker lga-app<br/>API + static UI"]
    DB[("D1 lga-db<br/>STRICT tables")]
  end
  L1["lenta.com account API<br/>(Qrator-protected)"]
  L2["integration.api.lenta.com<br/>(public catalog)"]
  GH["GitHub Actions<br/>CI + deploy"]

  SH --> S
  S -->|same-origin, owner's login| L1
  S -->|"POST receipts (write-only ingest token)"| W
  UI -->|session cookie| W
  W --> DB
  W -.->|Phase 06| L2
  GH -->|wrangler deploy, migrations| W
```

- **Cloud never touches the Lenta account** (Qrator blocks all cloud egress; ADR-020/021). Receipts are read on the owner's iPhone and pushed to the Worker.
- **Catalog and prices** come from Lenta's public Integration API directly from the cloud (Phase 06).
- Phase 03: foundation (Worker, D1, money/time cores, owner auth, CI/deploy). Phase 04: receipt ingestion from the iPhone (ADR-024), spending and receipts UI.

## 2. Repository layout (npm workspaces, TypeScript strict)

```
apps/
  worker/            Hono app: /api/v1/* routes; static assets from apps/web/public
  web/               vanilla ES-module UI (no build step) + lga-sync.js (Scriptable script for the iPhone)
packages/
  money/             integer-kopeck money + milli-unit quantities (no floats)
  lenta-time/        Lenta timestamp parser (Moscow wall-clock with misleading 'Z'; DeliveryDate = UTC date)
  lenta-receipts/    strict Lenta receipt parser + canonical fingerprint; `/testing` = synthetic fixtures
  infra-crypto/      tokens, SHA-256, constant-time compare, owner-password verifier
  infra-db/          D1 migrations (SQL, STRICT tables)
scripts/             CI guards and helpers
docs/                architecture, schema, testing, deployment, status; discovery and phase02 evidence
```

Packages planned by ARCHITECTURE_PROPOSAL §3 (domain-*, integration-*, infra-jobs, infra-notify) are added in the phases that need them.

## 3. Runtime and limits (verified in Phase 02)

| Resource | Free limit | Design rule |
|---|---|---|
| Worker CPU | 10 ms per HTTP request / Cron run | No heavy loops in request handlers; hashing only SHA-256 (no password stretching) |
| Requests | 100,000/day | Single owner, far below |
| D1 | 5 M rows read / 100 k written per day | Sessions: 1 write per login, `last_seen_at` at most hourly |
| D1 queries per invocation | 50 (a `batch()` counts as one) | Ingest: ≤ 10 receipts per call, one batch per receipt |
| Queues, Cron | 10,000 ops/day; 5 triggers | Not needed after ADR-024 (staleness computed on read) |

## 4. Key decisions

| ID | Decision | Status |
|---|---|---|
| ADR-001 | TypeScript modular monolith; domain without I/O | ACCEPTED |
| ADR-002 | Money = safe-integer kopecks (`@lga/money`), STRICT INTEGER columns | ACCEPTED, implemented |
| ADR-005b | Strict 0 RUB/month for all services | ACCEPTED |
| ADR-018 | Dedicated Lenta timestamp parser (`@lga/lenta-time`) | ACCEPTED, implemented |
| ADR-020 | No anti-bot circumvention | PROPOSED |
| ADR-021 | Receipts fetched on the owner's iPhone (Scriptable + Shortcuts), pushed to the Worker | ACCEPTED (owner, 2026-11-26) |
| **ADR-022** | Owner authentication (below) | **ACCEPTED for Phase 03** |
| ADR-023 | npm workspaces + `.npmrc legacy-peer-deps` (npm arborist crash on Vitest peer deps in workspaces) | ACCEPTED |
| **ADR-024** | Push ingestion protocol from the iPhone (below); supersedes the Cron/Queue pipeline of ADR-015 | **ACCEPTED for Phase 04** |
| ADR-017 | Receipt identity = Lenta `Id` + content fingerprint; same id, different content → conflict, original kept | ACCEPTED, implemented |

### ADR-022 — Owner authentication without paid services

- **Context:** ARCHITECTURE_PROPOSAL §6 named passkeys or Cloudflare Access. Cloudflare Zero Trust onboarding requires entering payment details even for the Free plan → violates ADR-005b. Expensive password hashing does not fit the 10 ms CPU budget.
- **Decision:** single owner password, chosen by the owner, stored **only** as a GitHub Actions secret (`LGA_OWNER_PASSWORD`, ≥ 16 characters). CI computes the verifier `SHA-256("lga-owner-password-v1:" + password)` and stores it as the Worker secret `OWNER_PASSWORD_SHA256`; the raw password never reaches Cloudflare or the repository. Login exchanges the password for a random 256-bit session token (cookie `lga_session`, `HttpOnly; Secure; SameSite=Strict`, 30 days); D1 stores only its SHA-256. Throttling: 5 failed attempts per 15-minute window → HTTP 429. Mutations require same-origin `Origin` and `application/json`.
- **Consequences:** offline guessing would require the Worker secret; online guessing is limited to 480 attempts/day against a ≥ 16-character secret. **Passkeys (WebAuthn)** remain the target for Phase 08 hardening.

### ADR-024 — Push ingestion from the iPhone

- **Context:** ADR-021 moved Lenta access to the owner's phone. ADR-015 (Cron enqueue, Queue work units `LIST_PAGE`/`FETCH_DETAIL`, leases) assumed the cloud fetches from Lenta; with push ingestion there is nothing for the cloud to fetch.
- **Decision:** synchronous, idempotent HTTP protocol (docs/API_SPECIFICATION.md): `config` → `list` (server answers which receipts need details) → `details` (≤ 10 per call) → `finish`. Authentication: write-only bearer token `lgai_…`, created by the owner in the UI, shown once, stored as SHA-256, revocable. The phone sends Lenta's JSON verbatim; parsing and all money logic run in the Worker (`@lga/lenta-receipts`). No raw payloads are stored: receipts that fail parsing are recorded with a code and re-requested on every sync until a parser fix imports them.
- **Health:** missing Lenta session cookie, or an empty list while receipts are already known inside the window (R36), → `reauth_required`; staleness (> 30 h without success) is computed on read. No Cron/Queue needed.
- **Amendment (2026-11-26):** the same phone token may read `GET /ingest/summary` (month aggregate + sync health) for the Scriptable home-screen widget. The widget also triggers a sync (≤ once per 20 min, 25 s budget) — widget refreshes happen while the phone is unlocked, which matters because iOS keeps WebView cookies unreadable while the device is locked (suspected cause of `NO_SESSION_TOKEN` in locked-phone automation runs; being confirmed with 1.1.0+ diagnostics).
- **Consequences:** freshness depends on the phone automation (≥ daily); the phone shows a throttled notification on failure; the UI shows reauth/stale banners.

### Lenta time semantics (corrected in Phase 04)

Captured 2026-11-26 from 32 receipts: `DeliveryDateTime` is Moscow wall-clock with a fake `Z` (Lenta UI shows the same time), and `DeliveryDate` is the **UTC** date of that instant — the previous day for purchases 00:00–03:00 MSK (8/32). Phase 03 assumed `DeliveryDate` = date part of the stamp; that invariant would have rejected those receipts. `@lga/lenta-time` now enforces the observed rule and accounts purchases in the Moscow month of the purchase.

## 5. Security baseline (Phase 03)

- Security headers on every response (CSP `default-src 'self'`, no inline scripts, `frame-ancestors 'none'`, HSTS, nosniff, no-referrer); `/api/*` responses `Cache-Control: no-store`.
- Secrets only in GitHub/Cloudflare secret stores; `scripts/check-forbidden.mjs` and gitleaks in CI.
- Lint bans: `Date.parse`, `new Date(<string>)`, `parseFloat`, `toFixed`, `Math.round`.
- TLS verification is never disabled (CI grep).
