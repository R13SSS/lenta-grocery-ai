# DECISIONS & RISKS — Phase 02 addendum

Base register: `docs/discovery/RISKS_AND_DECISIONS.md` v1.3 (unchanged, history).

## ADR-021 — Receipt ingestion on the owner's iPhone — **ACCEPTED** (owner, 2026-11-26 04:27 MSK)

- Primary: Scriptable script launched by an iOS Shortcuts automation; hidden WebView on `lenta.com/robots.txt`; same-origin list + details with headers from the page's cookies; POST receipts to the Worker with a write-only ingest token.
- Fallback: bookmarklet in a browser where the owner is logged in.
- Supersedes ADR-008 (direct HTTP from the cloud with stored Lenta tokens) — infeasible (Qrator).
- Consequences: Lenta credentials never stored in the cloud; receipt freshness depends on the phone schedule; watchdog on `last_ingest_at` notifies when stale.

## ADR-020 — No anti-bot circumvention — **PROPOSED**

No headless cloud browsers against lenta.com, no cookie replay from servers, no User-Agent spoofing, no CAPTCHA solving.

## ADR-022 — Owner authentication without paid services — **PROPOSED (Phase 03)**

See Phase 03 docs (`docs/ARCHITECTURE.md`).

## Risk changes

| ID | Change |
|---|---|
| R1, R3, R7 | **Materialised** for cloud egress → mitigated by ADR-021 |
| R2 | Session lifetime: owner ~1 month; monitored by the iPhone log |
| R21 | Lowered — median CPU ≈ 1 ms for a 200-line unit |
| R23 | Open — Queue consumer CPU on Free |
| R31 | **Closed** — Actions runs at $0 budget |
| R33 (new) | iPhone/Scriptable behaviour (background limits, iOS updates) — P3×I3, monitored via run log + notification |
| R34 (new) | Claude push access was blocked in Phase 02 — resolved 05:16 MSK |
| R35 (new) | 50 subrequests/invocation on Free — P2×I2 |
| R36 (new) | Guest-shaped empty list when the session token is missing — must be classified as "re-login needed", never as "no purchases" — P3×I4, handled in Phase 04 |
