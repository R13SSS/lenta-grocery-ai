# IPHONE_FEASIBILITY_LOG — on-device receipt sync (ADR-021)

| Field | Value |
|---|---|
| Device | Owner's iPhone, iOS 27.2.1, Scriptable |
| Script | `iphone/lga-diag.scriptable.js` v0.6 (diagnostic; talks only to lenta.com; statuses/counts only; local run log `lga-diag-log.jsonl`) |
| Verdict | **Feasible** — hidden, launched from Shortcuts, ~2 s per run |

## Runs

| Time (MSK) | Version | Context | Result | Notes |
|---|---|---|---|---|
| 04:39 | 0.2 | app | Fail — "unsupported result type" | page JS returned a Promise |
| 04:53 | 0.2 | app | Fail — home `loadURL` > 25 s | heavy page |
| 04:56 | 0.3 | app | list 200, **0 receipts** | no `Utk_SessionToken` → guest |
| 04:58 | 0.4 | app | Fail — hidden WebView does not run the site's app within 45 s | iOS throttles off-screen WebViews |
| 05:07 | 0.5 | app | **Success**: list 200 (8, newest 2026-11-25), details 200 (13 items), 1.9 s | |
| 05:11 | 0.6 | app | Success, 1.9 s | |
| 05:13:08 | 0.6 | **siri/shortcuts** | **Success**, 1.8 s | launched from iOS Shortcuts |
| 05:13:18 | 0.6 | **siri/shortcuts** | **Success**, 2.0 s | |

## Findings

| # | Question | Answer | Status |
|---|---|---|---|
| F1 | Hidden WebView passes Qrator? | Yes (`robots.txt` 0.3–0.6 s) | VERIFIED |
| F2 | Login persists between runs? | Yes over ~35 min; owner: ~1 month | PARTIAL |
| F3 | Header recipe works on the phone? | Yes | VERIFIED |
| F3b | Session re-creation via HTML fetch | implemented, not exercised | UNKNOWN |
| F4 | Works from Shortcuts? | Yes | VERIFIED (locked-screen schedule not separately confirmed) |
| F5 | Runtime | 1.8–2.0 s | VERIFIED |

## Design consequences

Hidden WebView → `/robots.txt` → (no session cookie: fetch HTML `/`) → list (+ pagination) + details same-origin → POST to the Worker with a write-only ingest token → local cursor. Never run the site's SPA hidden. Credentials never leave the phone.
