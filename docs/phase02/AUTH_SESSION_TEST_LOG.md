# AUTH_SESSION_TEST_LOG — Lenta Grocery AI (Phase 02)

| Field | Value |
|---|---|
| Date | 2026-11-26 |
| Secrets handled | None in chat, logs or repository. Owner logged in personally (SMS) inside Scriptable on the iPhone. In-page tests read cookie values only inside the page and never output them |

## 1. Sequence

| # | Time (MSK) | Step | Result |
|---|---|---|---|
| 1 | 01:28–01:46 | Unauthenticated `GET /api-gateway/v1/purchases` from Cloudflare (IAD, FRA) and GitHub runner | 401 Qrator JS challenge (all) |
| 2 | 01:50 | Decision: no cloud test with the owner's session | Would require replaying Qrator cookies (bypass) |
| 3 | 04:29 | Owner consent for in-page inspection (Chrome) and iPhone test | Granted |
| 4 | 04:3x | Chrome: header origins observed on the site's own request; reconstructed minimal set | list 200 (8), details 200 (13 items) |
| 5 | 04:5x | iPhone: owner logged in inside Scriptable (presented WebView) | Login persisted for all later runs |
| 6 | 04:56 | iPhone hidden run without `Utk_SessionToken` | list 200 but 0 receipts (guest response) |
| 7 | 05:07–05:13 | iPhone hidden runs with session cookie, incl. 2 from Shortcuts | list 200 (8), details 200 |

## 2. Findings

| Question | Answer | Status |
|---|---|---|
| Is the session usable from the cloud? | No (Qrator) | BLOCKED |
| Are SPA headers necessary? | Yes; minimal set: `SessionToken` (cookie `Utk_SessionToken`), `X-User-Session-Id` (cookie `UserSessionId`), `Deviceid` (cookie `Utk_DvcGuid`), `X-Retail-Brand: lo`, `X-Platform: omniweb`, `Client: angular_web_0.0.2`, `App-Version: 0.0.2`, `Accept` | VERIFIED |
| Without `SessionToken` | HTTP 200 with an empty list (guest) — **must not be treated as "no purchases"** | VERIFIED |
| Session lifetime | Owner reports the login lasts about a month; passport cookie expiry 30 days (Phase 01). Server-side TTL not measured | Owner statement / UNKNOWN |
| Refresh without SMS | Not observed yet | UNKNOWN |
| Expiry detection | Planned: missing `Utk_SessionToken` after HTML fetch of `/`, or 401/403, or guest-shaped response → "re-login needed" notification | DESIGN |

Cookie expiry is not inferred as token validity.
