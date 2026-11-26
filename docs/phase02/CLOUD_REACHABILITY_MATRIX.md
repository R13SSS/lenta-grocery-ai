# CLOUD_REACHABILITY_MATRIX — Lenta Grocery AI (Phase 02)

| Field | Value |
|---|---|
| Dates | 2026-11-26 01:28–01:46 MSK; device tests 04:39–05:13 MSK |
| Rules | Unauthenticated cloud requests only; no cookies/credentials from the cloud; no bypass attempts; honest User-Agent `lga-phase02-probe/0.1 (personal non-commercial project; low-rate test)`; ≤ 4 sequential requests per run |

## 1. Environments

| Env | Description |
|---|---|
| CF-IAD / CF-FRA | Cloudflare Worker `lga-phase02-probe` (Workers Free), invoked from the Claude workspace (→ IAD) and the owner's Chrome (→ FRA). Source: `probes/lga-phase02-probe.worker.js` |
| GHA | GitHub-hosted `ubuntu-latest`, workflow `lga-phase02-lenta-reach-actions.yml` (run id 45716034611) |
| iPhone | Owner's iPhone, Scriptable hidden WebView, owner's own login and network (`iphone/lga-diag.scriptable.js`) |
| (Phase 01) GCP-US, Claude desktop browser | historical |

## 2. Matrix

| Endpoint category | CF-IAD | CF-FRA | GHA | iPhone (hidden WebView, logged in) | GCP-US (P01) | Claude desktop browser (P01) |
|---|---|---|---|---|---|---|
| Integration API product detail | **200** | **200** | **200** | n/a | 200 | — |
| Integration API search | **200** | **200** | — | n/a | 200 | — |
| `lenta.com/` | **401 Qrator** | **401 Qrator** | **401 Qrator** | **200** (`/robots.txt`, no challenge) | 200 | 403 |
| `api-gateway/v1/purchases` without credentials | **401 Qrator** | **401 Qrator** | **401 Qrator** | 200 empty list (guest) when session token absent | — | — |
| Authenticated receipt list | BLOCKED | BLOCKED | BLOCKED | **200, 8 receipts** | — | — |
| Authenticated receipt details | BLOCKED | BLOCKED | BLOCKED | **200, 13 items** | — | — |

Repeatability: Integration API 200 in 5/5 cloud requests; `lenta.com` challenge in 8/8 cloud requests across 3 egress points; iPhone success in 4/4 runs (v0.5–v0.6), including 2 runs launched from iOS Shortcuts.

Every cloud `lenta.com` response: HTTP 401, `text/html`, 265 bytes, cookie `qrator_jsr`, body:

```html
<!DOCTYPE html>
<html><head>
<meta http-equiv="Content-Type" content="text/html; charset=utf-8"/>
<link rel="icon" href="data:,"/>
<meta name="referrer" content="no-referrer" />
<script src="/__qrator/qauth.js" charset="utf-8"></script>
</head><body></body>
</html>
```

## 3. Interpretation

| Question | Answer | Status |
|---|---|---|
| Can cloud runtimes reach the public Integration API? | Yes | **VERIFIED** |
| Can cloud runtimes reach `lenta.com` / `api-gateway`? | No — Qrator JS challenge before any application logic | **VERIFIED (blocked)** |
| Can the owner's own device reach the account API unattended? | Yes — hidden Scriptable WebView, launched from Shortcuts | **VERIFIED** |
| Why did GCP-US get 200 in Phase 01? | Unknown; not isolated (imitating a browser would be evasion) | UNKNOWN |
