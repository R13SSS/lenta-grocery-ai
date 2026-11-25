# TECHNICAL_FEASIBILITY — Lenta Grocery AI

| Field | Value |
|---|---|
| Document status | Phase 01 research report, version **1.3** (Phase 01.2). No implementation exists. |
| Research date | 2026-11-25; audit re-verification 2026-11-26 (sources accessed on these dates unless stated otherwise) |
| Evidence labels | **VERIFIED** = directly observed by Claude in this phase (request/response or screenshot). **DOCUMENTED** = stated in official documentation or the vendor's own published material. **PROBABLE** = strong indirect evidence (client code, third-party code, reputable reporting). **UNKNOWN** = not established. **BLOCKED** = could not be investigated with available access. |


## Revision history

| Version | Date | Change |
|---|---|---|
| 1.0 | 2026-11-25 | Initial research (VPS recommendation). |
| 1.1 | 2026-11-25 | Lenta purchase list/detail endpoints captured and analysed (32 receipts); owner answers → $0 Cloudflare recommendation. |
| 1.2 | 2026-11-26 | Phase 01.1 audit (see PHASE01_AUDIT_REPORT.md): D1 has no BigInt in its JS binding → money as safe-integer `number`; Workers Free CPU model and Queues added; GitHub Actions scheduling is best-effort; `@cf/nvidia/nemotron-3-120b-a12b` removed (deprecated 2026-11-20); GigaChat Freemium split corrected (includes 50 M Ultra) and eligibility marked UNVERIFIED; repository status verified (not created); receipt identity and timestamp caveats made explicit. Superseded statements are struck through or annotated, not deleted. |
| 1.3 | 2026-11-26 | Phase 01.2: owner confirmed **strict 0 RUB/month for all services** (OPEN-Q6 resolved, ADR-005b ACCEPTED); R2 and Cloudflare Email Sending marked not approved; notifications → Web Push + in-app; account readiness verified (see ENVIRONMENT_READINESS.md). v1.2 preserved in `history/v1.2/`. |

## 0. Executive summary

1. **Lenta catalog and prices: feasible, low risk.** Lenta publishes an **official, unauthenticated Integration API** (`integration.api.lenta.com`) and an official MCP server, described in `https://lenta.com/llms.txt`. Store lookup, product search and product details were called successfully from a cloud IP; prices are integers in kopecks. Barcodes are **not** exposed.
2. **Purchase history and receipts: endpoints captured and verified (update 2026-11-25, after the owner installed Claude in Chrome).** `GET /api-gateway/v1/purchases` (list, date window + limit/offset) and `GET /api-gateway/v1/purchases/details?id=…` (receipt detail) return structured JSON. All 32 receipts in the account were analysed: Σ line `PositionValue` = `PaySum` to the kopeck in 32/32; `TotalPrice − Saving = PaySum` in 32/32. **Each receipt line carries `Id` = the Lenta catalog product id** (verified against the official catalog API), so matching can be identifier-based. Amounts are JSON decimal numbers in rubles (not kopecks); weighed goods have a rounded `Quantity` — `PositionValue` is authoritative. See §2.3.
3. **Authentication: access + refresh tokens in httpOnly cookies (PROBABLE).** The lenta.com client bundle sets `PassportAccessToken` and `PassportRefreshToken` cookies (30-day cookie expiry) and contains a refresh-token flow and SMS-code endpoints (`authCodeSend`, `authCodeTokenGet`). This strongly suggests sessions can be renewed without a new SMS — server-side token lifetimes are UNKNOWN.
4. **Anti-bot: Qrator.** lenta.com is fronted by Qrator (`server: QRATOR`, `qrator_jsid` cookie). A US Google Cloud datacenter IP received HTTP 200; the Claude desktop app's built-in browser (different egress IP) received **HTTP 403 "Доступ к сайту lenta.com запрещен"**. Blocking is per-IP/reputation, not a blanket foreign-IP ban. Reachability from the chosen production IP must be tested (Phase 02).
5. **Geography is the dominant architectural constraint.** (a) Cloudflare-fronted resources have been throttled for Russian users since June 2025 (≈16 KB per connection reported); (b) GitHub access from Russia degraded in May and July 2026; (c) Groq, Gemini API and OpenAI do not serve Russia; OpenRouter blocks payments for Russia-associated accounts. **Revision 2026-11-25/26 (owner: strict 0 RUB/month for all services — confirmed 2026-11-26; no-VPN desirable but optional):** the Russian-VPS recommendation below is superseded by a $0 design — **Cloudflare Workers Free + D1** with **GitHub Actions** as secondary runner, **Workers AI** free allocation as primary AI and **GigaChat Freemium** (eligibility UNVERIFIED; asynchronous batch from Actions, where the Russian Trusted Root CA can be installed with verification on) as second AI provider. Audit 1.2 adds a CPU-bounded Cron→Queue work-unit pipeline because Workers Free allows 10 ms CPU per HTTP request/Cron run. See ARCHITECTURE_PROPOSAL.md §2 and §4.
6. **Cloudflare is viable for back-end jobs but weak for this user.** Browser Run (formerly Browser Rendering) supports storage-state persistence via KV, but browser sessions are ephemeral (idle timeout ≤ 10–20 min, conflicting docs). Workers cannot be given a custom CA, which likely prevents calling GigaChat (requires the Russian Trusted Root CA). User-facing access from Russia is at risk (accepted by owner 2026-11-25).
7. **Overall: FEASIBLE.** Remaining hard gate for Phase 02: prove that the captured endpoints work **from a server** with stored tokens (token TTL/refresh, Qrator acceptance of the server IP). If token refresh fails, the system still works but needs periodic user-assisted re-login.

---

## 1. Tooling actually available during this phase

| Tool | Status | Notes |
|---|---|---|
| Cloud sandbox (Linux, curl, Python, Node) | Available | Egress IP observed: US, Google LLC ASN. Used for public endpoint tests. |
| WebSearch / WebFetch | Available | Used for documentation. |
| GitHub integration | Available; can push to existing repos, **cannot create repositories** (HTTP 403 "Resource not accessible by integration", 2026-11-25) | Account `R13SSS`; repos: `korzina` (legacy Cart — untouched; last push 2026-11-25T17:18Z, before this work), `rbx`. **Re-verified 2026-11-26: no `lenta-grocery-ai` repository exists.** Documents are delivered as files and stored in the Claude Project; repo creation is owner action OWNER-A2. |
| Claude in Chrome extension | Not connected initially; **connected later on 2026-11-25** | Used for read-only inspection of the owner's own purchase-history requests (§2.3 update). Header *values* (tokens) were held only in page memory, never printed or stored; page memory cleared and tab closed afterwards. |
| Claude desktop built-in browser | Available but **blocked by Lenta (403)** | See §2.5. |
| Computer use on user's PC | Available, **read-only for browsers** | Used for one screenshot of the user's open "История покупок" page in Yandex Browser. No clicks/typing possible. |
| Gmail connector | Available | Searched for Lenta e-receipts (last 120 days): none found. |

No credentials, SMS codes or cookies were requested, read or recorded.

---

## 2. Investigation A — Lenta website

### 2.1 Front end and infrastructure

| Finding | Status | Evidence |
|---|---|---|
| lenta.com is an Angular SPA with SSR; release header `x-web-release: web-12.0.904` | VERIFIED | Response headers from sandbox, 2026-11-25 |
| Edge/anti-bot provider is **Qrator** (`server: QRATOR`) | VERIFIED | Response headers on `/` and `/api-gateway/...` |
| Static assets on `sitecdn.api.lenta.com`; images on `cdn.api.lenta.com` | VERIFIED | HTML and API responses |
| Web API base `https://lenta.com/api-gateway/v1/...`; requests carry headers such as `SessionToken`, `DeviceId`, `X-Device-Id`, `X-Retail-Brand`, `X-Domain`, `X-Delivery-Mode`, `X-Platform: omniweb`, `Client: angular_web_*` | PROBABLE | Header-name enum in client bundle (`main-*.js`); matches third-party parser `KolManis/tt_cenozavr` (GitHub, 2026) |
| Unauthenticated `POST /api-gateway/v1/catalog/items` from a datacenter IP returns HTTP 400 `BAD_REQUEST` (not a Qrator block) | VERIFIED | Sandbox request without session headers |

### 2.2 Authentication (phone + SMS)

| Question | Answer | Status | Evidence |
|---|---|---|---|
| How does phone auth work? | Two-step: request code (`authCodeSend`, response has `sent`, `timeout`), then exchange code for token (`authCodeTokenGet`, response has `token`). Social login (VK ID / Yandex ID) exists behind experiment flags. | PROBABLE | Client bundle identifiers: `AuthCodeSend`, `AuthCodeTokenGet`, validation errors `AuthCodeSendIsEmpty`, `AuthCodeTimeoutIsEmpty`, `AuthCodeTokenGetIsEmpty`; flags `exp_gr_2584_auth_vk_id_yandex_id`, `exp_gr_4932_auth_all_metod` |
| Exact endpoints, payloads | — | **UNKNOWN** | Lazy-loaded chunks not captured; HAR needed |
| Where is session state stored? | Cookies `PassportAccessToken` and `PassportRefreshToken`, set **httpOnly**, `path=/`, cookie expiry **30 days**; plus `Utk_SessionToken` / `SessionToken` header, device id cookies (`deviceid`, `Utk_DvcGuid`), `UserSessionId`, and `qrator_jsid` | PROBABLE | Client bundle: `cookieService.set('PassportAccessToken', …, {expires: addDays(new Date, 30), path: '/', httpOnly: true})`, same for refresh token |
| Local Storage / IndexedDB used for auth? | Not for the passport tokens (httpOnly cookies cannot be read by JS); other app state may use Local Storage | PROBABLE | Same |
| Session validity | Cookie expiry 30 days; **server-side access/refresh token TTL unknown** | UNKNOWN | — |
| Renewal without SMS | A refresh-token flow exists (`REFRESH`, `PassportRefreshToken`, feature flag `exp_br_1521_refresh_auth_token` currently gated to a test group) | PROBABLE | Client bundle |
| Can state be restored across independent cloud executions? | Yes **if** the cookies/tokens are exported and re-imported (Playwright `storageState`, or direct HTTP with the cookie jar). Whether Lenta binds tokens to device id / IP / `qrator_jsid` is UNKNOWN. | PROBABLE / UNKNOWN | Playwright storageState docs; Cloudflare Browser Run storage-state guide |
| CAPTCHA / extra verification | Qrator JS challenge observed in the client (`qrator_auth` listed as a runtime-recovery trigger). No CAPTCHA observed on the public pages fetched. Behaviour on the SMS step from a datacenter IP UNKNOWN. | PROBABLE / UNKNOWN | Client bundle; sandbox fetches |

**Key distinction (required by the phase brief):** a *persistent browser session identifier* (e.g., a Browser Run `sessionId` or a reused Playwright context) only means a browser process is still alive. A *persistent authenticated user session* means Lenta still accepts the tokens. The first is short-lived on every serverless browser platform (§3.1); the second depends on Lenta's token TTL and refresh policy, which is UNKNOWN. The design must therefore persist **tokens/cookies**, not browser processes.

### 2.3 Purchase history and receipts

| Finding | Status | Evidence |
|---|---|---|
| Web account has "Личный кабинет → История покупок" with per-purchase pages; also "Купленные товары", "История начислений" | VERIFIED | Screenshot of user's own Yandex Browser, 2026-11-25 |
| Purchase page URL/breadcrumb shows an identifier shaped like `Покупка №10/45/245/307/2026-11-25` | VERIFIED (shape) | Screenshot |
| Interpretation of that identifier: `10` = store alias (matches `ТК10`), then likely cash register / shift / receipt number, then date | PROBABLE | `aliasId: 10` for store id 46 from Integration API |
| Page shows: purchase type ("Покупка в ГиперЛенте"), store address, date and time (to the minute), item count, per line: product name, line total, quantity with unit ("4 шт"), unit price ("51,99 ₽/шт"), product image | VERIFIED | Screenshot |
| In-store purchases are available in the **web** account (not only the mobile app) | VERIFIED | Screenshot |
| JSON endpoints for list and detail | **VERIFIED** (update) | See "Captured account endpoints" below |
| History tabs: "Доставка и самовывоз" (uses `POST /api/rest/orderSearch`), "Магазины" (in-store, uses `/api-gateway/v1/purchases`), "Доставка", "Самовывоз" | VERIFIED | Claude in Chrome, owner's session |
| Export/download of receipts in the UI | Not seen | No export control on list or detail pages |
| E-mail e-receipts | Not active for this user (no Lenta mail in 120 days). Lenta can e-mail receipts when the loyalty card is used and an e-mail is on file (Upmetric module). | VERIFIED (absence) / DOCUMENTED (capability, press) | Gmail search; ComNews 2023-12-05 |
| ФНС "Мои чеки онлайн" | Since 1 March 2025 stores receipts from online cash registers; login by phone + SMS; sellers may send receipts there only with buyer consent. Public API for individuals: not found. | DOCUMENTED (Kontur, Sovcombank journal) / UNKNOWN (API) | See Sources |

#### Captured account endpoints (VERIFIED 2026-11-25, owner's own session, read-only)

| | Purchase list | Receipt detail |
|---|---|---|
| Method / path | `GET https://lenta.com/api-gateway/v1/purchases` | `GET https://lenta.com/api-gateway/v1/purchases/details` |
| Query | `startDate=YYYY-MM-DD`, `endDate=YYYY-MM-DD`, `operationType=all`, `limit`, `offset` (UI uses limit 8 and a 3-month window; `limit=50` and a 1-year window also accepted) | `id=<store>/<n>/<n>/<n>` (list `Id`, URL-encoded, **without** the date suffix) |
| Auth | Session cookies (incl. httpOnly passport cookies) **plus** request headers set by the SPA: `SessionToken`, `Deviceid`, `X-Device-ID`, `X-User-Session-Id`, `X-Retail-Brand`, `X-Platform`, `X-Domain`, `X-Delivery-Mode`, `X-Organization-Id`, `X-Query-Host`, `Client`, `App-Version`, `X-Device-*`, `Experiments` (+ tracing headers). A plain `fetch` with cookies only → **HTTP 400** | same |
| Response | `{ "OrderList": [ { Id, PavilionOrderId, DeliveryDate, DeliveryDateTime, DeliveryAddress, DeliveryStoreTitle, MarketType, StoreType, PaySum, Saving, SavingLenta, Loyalty{Applied, Points}, Stamps{DebitedStamps, ReceivedStamps} } ] }` | `{ "OrderList": [ { …header fields above (no Id) + TotalPrice, TotalNds, AssemblyCost, DeliveryPrice, GoodsCount, OrderItemList: [ { Id, Name, Quantity, Price, PriceWeight, PositionValue, FlagWeightGood, ImageSmallUrl, IsInFavorite } ] } ] }` |
| Pagination | `offset += limit` until an empty `OrderList` (no total count returned) | n/a |
| Related | `GET /api-gateway/v1/feedback/ask/list?purchaseIds=…&purchaseType=shop` (ratings) — not needed | |

Observations over **all 32 receipts** in the account (186 lines, 10 weighed lines; stores ТК10 ×29, ТК3550 ×3):

| Check | Result |
|---|---|
| Σ `PositionValue` (in kopecks) = `PaySum` | **32 / 32** |
| `TotalPrice − Saving = PaySum` | **32 / 32** |
| Line `Id` equals Lenta catalog product id | **VERIFIED** for 4/4 ids checked against `integration.api.lenta.com/catalog/v1/items/{id}` |
| `PositionValue = Price × Quantity` | **Not always**: 9 of 10 weighed lines differ (e.g. `Quantity 0.44`, `Price 399.99`, `PositionValue 175.20`) → `Quantity` is rounded to 0.01 kg, `PositionValue` is authoritative |
| Weighed goods | `FlagWeightGood: "1"`, `Quantity` in kg (decimal), `Price`/`PriceWeight` per kg |
| Negative values / refunds | None observed in 32 receipts → refund representation still **UNKNOWN** |
| `DeliveryDateTime` | String like `2026-11-25T21:12:34Z`, but the UI shows 21:12 for that purchase and it was before 23:01 MSK on the same day → the value is **Moscow local time with a misleading `Z` suffix** (VERIFIED by contradiction). Parse as `Europe/Moscow`, not UTC. |
| Money format | JSON numbers in rubles with 2 decimals (`599.99`) → must be parsed into integer kopecks via decimal-string parsing, never float arithmetic |
| History depth | Requests for 2020-01-01…2026-08-25 return 0 receipts; oldest receipt 2026-09-09. Either the account history starts there or the server retains only ~3 months — **UNKNOWN** (ask owner when card use began; re-check in Phase 02) |
| Per-line regular price / per-line discount | **Not provided** — only receipt-level `TotalPrice` and `Saving` |
| Fiscal identifiers (ФН/ФД/ФПД), payment method | Not provided |

#### Receipt field availability

| Field | Status | Note |
|---|---|---|
| Receipt identifier | VERIFIED (format) | `Id` e.g. `10/45/245/307` (+ `/YYYY-MM-DD` in UI URLs and feedback API); fiscal ids not provided. **Global uniqueness of `Id` alone NOT verified** (32 receipts over 2.5 months; counters may reset) → composite identity, ARCHITECTURE_PROPOSAL §5.3 |
| Purchase date and time | VERIFIED | Second precision, local MSK time despite `Z` |
| Store | VERIFIED | `DeliveryStoreTitle` (`ТК10` = alias id), address, `MarketType` |
| Product name | VERIFIED | `Name`, store verbatim |
| Product identifier | **VERIFIED** | `Id` = catalog product id. Barcode not provided |
| Quantity / unit | VERIFIED | pieces (integer) or kg (`FlagWeightGood = "1"`, decimal, rounded) |
| Unit price | VERIFIED | `Price` (= `PriceWeight` in all observed lines) — price actually charged |
| Original (pre-discount) price, per-line discount | **Not provided** | Receipt-level `TotalPrice`, `Saving`, `SavingLenta` only |
| Final paid amount per line | VERIFIED | `PositionValue` |
| Receipt total | VERIFIED | `PaySum` (paid), `TotalPrice` (before discounts), `TotalNds` (VAT) |
| Bonuses | PROBABLE | `Loyalty.Points` (earned), `Loyalty.Applied` (spent?) — semantics UNKNOWN; `PaySum` still equals Σ lines when `Applied ≠ 0` (1 case) |
| Refunds / corrections | UNKNOWN | None in sample |
| Maximum accessible history | UNKNOWN | See above |

### 2.4 Product catalog (official Integration API)

Lenta's own `https://lenta.com/llms.txt` documents the **Integration API** (base `https://integration.api.lenta.com`, no authentication, JSON) and an **official MCP server** (`https://mcp.lenta.com/mcp`, Streamable HTTP, no authorization).

| Endpoint (as documented) | Tested | Result |
|---|---|---|
| `GET /v1/stores?retailBrand=lo` | — | DOCUMENTED |
| `GET /v1/stores/nearest/hub?latitude&longitude&retailBrand=lo` | Yes | **VERIFIED 200**; returns `id`, `aliasId`, `name`, `shopType`, `address`, `city`, `timezone`, `distance` (m). Results were **not** sorted by distance despite the docs (conflict noted). The user's store: `id 46`, `aliasId 10`, `ТК10`, `shopType HM`, nab. Obvodnogo kanala 118 k7. |
| `GET /catalog/v1/items?stores&channel&retailBrand&query&limit&offset` | Yes | **VERIFIED 200 with `channel=lo`**; response `{categories[], items[], total}`. **HTTP 500 with `channel=cc`** (also for the documented example). The MCP server only offers `lo` and `locc`, so `cc` appears unsupported in practice. |
| `GET /catalog/v1/items/{id}?stores&channel&retailBrand` | Yes | **VERIFIED 200 with `channel=lo`**, 500 with `cc` |
| `GET /catalog/v1/categories?stores&channel&retailBrand` | Yes (cc) | 500 with `cc`; `lo` not tested |
| MCP tools: `storefront_products_search`, `storefront_product_details`, `storefront_categories`, `storefront_resolve_store`, `storefront_stores_list`, `storefront_cart_link_create` | Yes (`initialize`, `tools/list`) | **VERIFIED** |

Item fields observed (product detail, store 46, channel `lo`): `id`, `name`, `slug`, `categoryId`, `storeId`, `count` (stock-like), `isWeight`/`features.isWeight`, `features.{isAdult, isAlcohol, isBlockedForSale, isMarkType, isMercurial, isOnlyPickup, isPartner, isPromo}`, `prices.{price, priceRegular, cost, costRegular, discount, discountPercentage, isLoyaltyCardPrice, isPromoactionPrice}`, `weight.{gross, net, package}` (e.g. `"950г"`), `dimensions`, `saleLimit`, `images[]`.

- **Prices are integers in kopecks** (e.g. `13999` for a product shown elsewhere as 139.99 ₽; third-party parser divides by 100). VERIFIED (value) / PROBABLE (unit).
- **Brand** is not a separate field; it appears in the name (upper case). **Barcode/EAN is not exposed.** VERIFIED (absent in responses).
- **Store-dependent prices**: requests require `stores`; promotions are per store/channel. DOCUMENTED.
- **Online vs shelf price**: the API exposes online channels (`lo` delivery, `locc` online pickup). They can differ from what was paid in store: product `689468` was 129.99 ₽ on the 2026-11-21 receipt and 154.99 ₽ in the `lo` catalog on 2026-11-25 (promo timing or channel difference — cause UNKNOWN). Treat catalog prices as **estimates**, never as receipt prices.
- **Personal loyalty discounts**: `isLoyaltyCardPrice` flag exists; personal coupons are not in this unauthenticated API. PROBABLE.

**Recommended price strategy:** (1) actual paid prices come only from receipts; (2) current estimates from the Integration API for store 46, channel `lo`, stored as dated price observations with channel and promo flags; (3) the estimator always shows provenance (receipt-based vs catalog-based, age of observation) and never invents a price when none exists.

### 2.5 Restrictions, geography, anti-bot, terms

| Observation | Status |
|---|---|
| US Google Cloud datacenter IP → `lenta.com/` 200, Integration API 200 | VERIFIED |
| Claude desktop app built-in browser (on the user's PC; egress differs from the user's normal browser, most likely through the VPN client running on that PC — PROBABLE) → **403 Qrator block page** | VERIFIED |
| User's Yandex Browser on the same PC → account pages load normally | VERIFIED (screenshot) |
| Third-party parsers (2026) copy `qrator_jsid` from a real browser and add proxy rotation and 429/403 back-off | PROBABLE (indicates Qrator rate limiting on the web API) |
| Lenta's terms of use regarding automated access | **UNKNOWN** — not located in this phase. Lenta itself publishes APIs "for AI assistants" (llms.txt), which signals tolerance for automated catalog access; personal-account automation is a grey area. To review in Phase 02. |

Implication: production must run from an IP that Qrator accepts, at low request rates, using the user's own account only. The VPN/egress used by the Claude desktop app is not representative.

---

## 3. Investigation B — Cloud automation

### 3.1 Cloudflare (Workers, Cron, Browser Run, D1, KV, R2, Queues, Secrets)

| Item | Finding | Status |
|---|---|---|
| Browser Rendering renamed **Browser Run** (Apr 2026); Paid concurrency raised | Changelog 2026-04-15 | DOCUMENTED |
| Workers Free: **10 browser-minutes/day**, 3 concurrent browsers, 1 new browser / 20 s, 60 s idle timeout | Limits page | DOCUMENTED |
| Workers Paid: 10 browser-hours/month included, then $0.09/h; 10 concurrent (monthly avg) included, then $2/browser | Pricing page | DOCUMENTED |
| `keep_alive` extends idle timeout — **10 min** (Playwright guide) vs **20 min** (limits page) | Conflicting official pages | DOCUMENTED (conflict) |
| Sessions also close when Browser Run releases a new version | Limits page | DOCUMENTED |
| Cookies, Local Storage and IndexedDB can be exported with Playwright `context.storageState({indexedDB: true})` and stored in KV, then restored in a new context | Browser Run Playwright guide | DOCUMENTED |
| Session Storage is not part of storageState | Playwright behaviour | PROBABLE |
| Browser "profiles" persisting across runs | Not offered; persistence = storageState you store yourself | DOCUMENTED (absence of feature in docs reviewed) |
| D1: Free 500 MB/db, 5 GB/account, Time Travel 7 days; Paid 10 GB/db, Time Travel 30 days; 100 bound params; 30 s query limit | D1 limits | DOCUMENTED |
| D1 transactions: no `BEGIN TRANSACTION`; `db.batch()` is atomic | D1 blog / limits | DOCUMENTED |
| Workers AI: 10,000 Neurons/day free; some heavy models now require Workers Paid ($5/mo) | Pricing; changelog 2026-07-28 | DOCUMENTED |
| Workers Free CPU (re-verified 2026-11-26) | 10 ms per HTTP request and per Cron Trigger; fetch/KV/DB waits excluded; consistent overruns → Error 1102 / outcome `exceededCpu` | DOCUMENTED |
| Queues on Workers Free | Available: 10,000 operations/day, 24 h retention; consumer CPU default 30 s per invocation, page states limits apply to Free and Paid | DOCUMENTED — **to be measured** (TQ11) |
| D1 JS binding types | No BigInt; Number for INTEGER/REAL; STRICT tables recommended | DOCUMENTED |
| D1 Free limit enforcement | Queries fail on exceeding daily row read/write limits (from 2026-09-01) | DOCUMENTED |
| Custom CA for outbound `fetch` from Workers | Not supported in docs reviewed → GigaChat (Russian Trusted Root CA) likely unreachable from Workers | PROBABLE |
| Russian users' access to Cloudflare-fronted sites | Throttled since June 2025 (Cloudflare: ISPs allow ~16 KB per resource); RKN recommended leaving Cloudflare | PROBABLE (reputable reporting + Cloudflare statement as reported) |
| Qrator acceptance of Cloudflare Workers egress IPs | UNKNOWN — must test |

Assessment: Cloudflare can run scheduled jobs and store data cheaply, and Browser Run can restore an authenticated state from KV. It is **not** recommended as primary because (a) the user-facing API/app is at risk of being unreachable from Russia without VPN, (b) GigaChat is likely unusable from Workers, (c) the free browser quota is small, (d) Qrator acceptance of Workers egress is untested.

### 3.2 Alternatives compared

| Criterion (comparison as of v1.0; recommendation revised below) | Russian VPS (Node.js + Playwright + PostgreSQL) | Cloudflare (Workers + D1 + Browser Run) | Foreign VPS (EU) | Managed browser SaaS (e.g., Browserbase-type) | GitHub Actions cron |
|---|---|---|---|---|---|
| Reachable by user from Russia w/o VPN | Likely yes (PROBABLE) | At risk | Varies by hoster; some foreign ranges blocked | n/a (backend only) | n/a |
| Lenta reachability | Russian IP — likely good (UNKNOWN until tested) | UNKNOWN | Datacenter IP worked in test | UNKNOWN | Azure IPs, UNKNOWN |
| Session persistence | Full control: encrypted token store, long-lived browser optional | storageState in KV; browser ephemeral | Full control | Vendor-specific contexts | Must store tokens externally |
| AI providers allowed by their terms | GigaChat, Yandex (Russian) | Workers AI, Yandex; GigaChat likely not | Foreign providers technically reachable, but **using them for a Russia-based user conflicts with their terms** | — | — |
| Cost | ≈ 450–2,140 ₽/month (sources conflict; verify at purchase) | $0 free tier; $5/month Paid | ~€4–6/month + payment difficulty from Russia | Usually $20+/month, foreign payment | Free (limits) |
| Ops complexity | Medium: OS updates, backups, TLS | Low | Medium | Low | Low but fragile |
| Scheduling | systemd timers / in-app job queue | Cron Triggers | same as VPS | — | cron syntax, best-effort timing |

~~Recommendation (initial): Primary = Russian VPS; fallback = Cloudflare.~~

**Recommendation (revised 2026-11-25 after owner set a 0 ₽ budget and made no-VPN optional):** Primary = **Cloudflare Workers Free + D1 + KV**, with **GitHub Actions** (private repo, 2,000 Linux min/month on GitHub Free — DOCUMENTED) as secondary runner for the Lenta-sync fallback, GigaChat batch jobs and backups. Workers Free limits that matter (DOCUMENTED): 100,000 requests/day, **10 ms CPU per request and per Cron run**, 50 subrequests per invocation, 5 Cron Triggers per account. If Qrator rejects both Cloudflare and GitHub-runner IPs (Phase 02), there is no $0 cloud path → project blocker to escalate.

### 3.3 Synchronization reliability (conceptual, not implemented)

- **Triggers:** Cloudflare Cron (primary, to verify in Phase 02) enqueues work; manual "Sync now"; post-reauth catch-up; watchdog on `last_success_at`. GitHub Actions schedules are **best-effort** ("can be delayed during periods of high loads"; "some queued jobs may be dropped"; only the default branch) and are never the primary scheduler. Detailed CPU-bounded design: ARCHITECTURE_PROPOSAL.md §4.
- **Detection:** fetch first page of purchase list; stop when a known `external_receipt_id` is reached; fetch details only for new ones.
- **Backfill:** separate job paging backward until the source returns no more data; rate-limited (e.g., 1 request / 3–5 s), resumable via cursor stored in `sync_jobs`.
- **Dedup:** unique `(source, external_receipt_id)` plus SHA-256 of the canonical raw payload; identical re-imports are no-ops; changed payload for the same id is stored as a new raw version and flagged for review (never overwrites silently).
- **Retries:** exponential back-off with jitter (e.g., 30 s, 2 min, 8 min, 30 min; max 5) for network errors, 5xx, 429; honour `Retry-After`.
- **Qrator/403:** treat as `BLOCKED_BY_EDGE`, back off for hours, notify after N consecutive failures.
- **Session expiry:** 401/redirect-to-login → attempt token refresh once → if it fails, set integration state `REAUTH_REQUIRED`, notify user, pause scheduled syncs.
- **Recovery after downtime:** next successful run performs incremental catch-up from the newest stored receipt; backfill job resumes from its cursor.
- **Observability:** every run writes a `sync_runs` row (start, end, status, counts, error class) — no secrets or personal data in logs.

---

## 4. Investigation C — AI providers

All values from official pages on 2026-11-25 unless marked otherwise. "Russia" = whether the provider serves users/requests associated with Russia.

| Provider | Model IDs (examples, current) | Free tier | Limits | Russia | JSON/structured | Context | Notes |
|---|---|---|---|---|---|---|---|
| **GigaChat (Sber)** | `GigaChat-2` (Lite), `GigaChat-2-Pro`, `GigaChat-2-Max`, `GigaChat-3-Ultra` (freemium only) | **Freemium for individuals: 365 M tokens / 12 months** (250 M Lite, 40 M Pro, 25 M Max, 50 M Ultra — corrected 2026-11-26; v1.0 omitted Ultra). **Eligibility of newly registered accounts UNVERIFIED:** the page (updated 2026-10-07) says that from 2026-09-01 new clients or clients who never bought packages pay via cloud.ru, and does not state whether they receive this Freemium | **1 concurrent stream** for individuals | **Serves Russia** | `response_format: json_schema` (docs; SDK marks beta) + function calling | Not confirmed this phase | Freemium is for **personal non-commercial use** only; requires **Russian Trusted Root CA** in the client; Sber may end Freemium at its discretion |
| **Yandex AI Studio** | YandexGPT family (Lite/Pro 5.x), also hosted open models (DeepSeek V3.2, Qwen3-235b) | No standing free tier found for API | Quotas per cloud | **Serves Russia** | OpenAI-compatible API (secondary source) | UNKNOWN | Paid; reported ~0.40 ₽ / 1k tokens for YandexGPT 5.1 Pro (2025 press); verify current price before use |
| Groq | `openai/gpt-oss-120b`, `openai/gpt-oss-20b`, `qwen/qwen3.8-27b` | Yes | e.g. gpt-oss-120b: 30 RPM, 1K RPD, 8K TPM, 200K TPD | **Restricted (Russia excluded)** | Yes | — | Excluded by provider terms |
| Gemini API | — | Yes | — | **Russia not in available regions** | Yes | — | Excluded |
| OpenAI | — | No | — | **Not supported** | — | — | Excluded |
| OpenRouter | `:free` variants | 50 req/day (20/min); 1,000/day after $10 credits | — | **Payments blocked for Russia-associated accounts since May 2026**; message says usage "associated with your geography" is not supported | Model-dependent | — | Not recommended (terms + payment) |
| DeepSeek | `deepseek-flash` (V4.1-Flash), `deepseek-v4-pro` | No free API tier | — | Not restricted in docs reviewed; payment from Russia via intermediaries (secondary sources) | JSON output: yes | 1 M | Paid: $0.15–0.30 / M input (miss), $0.60–1.20 / M output (Flash) |
| Qwen (Alibaba Model Studio, Singapore) | `qwen-plus`, `qwen3.7-plus`, … | New-user free quota per model, 90 days | per model | UNKNOWN for Russia | Yes | — | Expiring credit, not a standing tier |
| Cloudflare Workers AI | catalog of open models | 10,000 Neurons/day | — | Cloudflare access from Russia degraded | Model-dependent | — | Only relevant in the Cloudflare fallback |

**Recommendation (revised for 0 ₽):** Primary **Cloudflare Workers AI** free allocation (10,000 Neurons/day; current candidates verified 2026-11-26 against model pages, pricing (updated 2026-11-18) and the deprecation changelog: `@cf/google/gemma-4-26b-a4b-it` (256k context; 9,091 / 27,273 Neurons per M input/output tokens), `@cf/zai-org/glm-4.7-flash` (131k context; "100+ languages"; 5,500 / 36,400), `@cf/openai/gpt-oss-20b` (18,182 / 27,273); none marked deprecated or Paid-only. ~~`@cf/nvidia/nemotron-3-120b-a12b`~~ removed: deprecated 2026-11-20 (returns 410). `@cf/deepseek-ai/deepseek-v4.1-flash-1017` excluded: requires a paid billing method. Russian quality to evaluate in Phase 07. The free allocation is a hard ceiling: on Workers Free "further operations will fail with an error". Second provider **GigaChat Freemium (eligibility UNVERIFIED)**, invoked **asynchronously** from GitHub Actions batch jobs (minutes, not guaranteed — not a low-latency API) with TLS verification kept on via the Russian Trusted Root CA because TLS to `api.giga.chat` and `gigachat.devices.sberbank.ru` failed upstream certificate verification at the sandbox's TLS-inspecting egress proxy, which uses standard public roots (PROBABLE: non-public Russian CA, consistent with Sber's documentation; Workers cannot add custom CAs). Yandex AI Studio and DeepSeek excluded (paid). If both are unavailable, AI features degrade to saved recipes and rule-based suggestions. All output validated with Zod schemas; invalid output is rejected, never "repaired" into financial data.

Russian-language quality is a requirement; GigaChat and YandexGPT are Russian-first models (DOCUMENTED by vendors). Comparative quality on our prompts: UNKNOWN → evaluate with a small prompt suite in Phase 07.

---

## 5. Database

| Option | Fit | Notes |
|---|---|---|
| ~~PostgreSQL 16+ on the VPS (recommended in v1.0)~~ — superseded by D1 (0 ₽) | Full ACID transactions, `CHECK` constraints, partial unique indexes, `numeric`/`bigint`, JSONB for raw payloads, mature migration tooling | Backups via `pg_dump` nightly + WAL archiving optional; off-site copy to S3-compatible storage (e.g., Russian object storage) |
| **Cloudflare D1 (recommended since v1.1)** | SQLite semantics, 500 MB free / 10 GB paid, Time Travel 7/30 days, batch-only atomicity. **JS binding: "BigInts are not yet supported"; integers read back as `Number`, safe up to `Number.MAX_SAFE_INTEGER`** → money as safe-integer `number` (ADR-002 rev. 1.2). Free daily row limits are enforced (queries fail) since 2026-09-01. | Adequate data volume for one user; weaker transactional ergonomics |
| SQLite file on VPS | Simple | Fewer concurrency guarantees; no clear gain over Postgres here |

Data volume estimate (PROBABLE): ~10 receipts/month × ~20 lines → < 5,000 lines/year; price observations for a few hundred tracked products daily → < 200k rows/year. Any option fits.

---

## 6. Frontend and widget

- React + TypeScript + Vite: suitable (mobile-first PWA).
- **Hosting:** GitHub Pages is DOCUMENTED-free but GitHub availability from Russia degraded in 2026 (PROBABLE). Recommended: serve the built SPA from the same VPS (same origin → no CORS, simpler auth). GitHub Pages remains optional.
- **Scriptable widget:** read-only endpoint `GET /api/widget/v1/summary` with a bearer token stored only on the phone; token is random (≥ 256 bits), stored server-side as a hash, scope `widget:read`, revocable and rotatable; strict rate limit.

---

## 7. Financial correctness (rules summary — full spec in ARCHITECTURE_PROPOSAL.md §7)

Integer kopecks as JavaScript safe-integer `number` (`Number.isSafeInteger` enforced; SQLite `INTEGER`; no BigInt — D1 binding limitation; Lenta decimals parsed from their string form, no float arithmetic) for every amount; quantities as integer milli-units; receipt values stored as given and never recomputed; derived totals computed deterministically and compared (reconciliation status); refunds: **representation UNKNOWN — ingestion pending evidence**, unknown structures fail closed; month boundaries in configured time zone (`Europe/Moscow`); estimates and actuals in separate tables; corrections are new audit rows, not updates.

---

## 8. What could not be verified (and how to get it)

| Item | Why not | How to obtain |
|---|---|---|
| ~~Purchase-history and receipt-detail endpoints~~ | **Resolved 2026-11-25** via Claude in Chrome (§2.3) | — |
| History depth (oldest receipt 2026-09-09) and refund representation | Not determinable from 32 receipts | Owner states when loyalty-card use began; re-query periodically; capture a refund when one occurs |
| Origin of SPA header values (`SessionToken`, `Deviceid`, `X-User-Session-Id`, …) and whether requests work from a server with only these + cookies | Values were deliberately not extracted | Phase 02 spike with owner consent |
| Login endpoints, token TTL, refresh behaviour | No login flow was triggered (would require the owner's SMS) | Owner performs logout → login while Claude in Chrome records network metadata; multi-day refresh observation. |
| Lenta account-API reachability from Cloudflare Worker/Queue egress and from GitHub Actions runners (rev. 1.2; v1.0 listed a Russian VPS) | No such infrastructure yet | Phase 02 spike probes (owner consent for tokens). |
| Owner-network reachability of a Worker URL without VPN (informational; VPN accepted) | Requires the owner's network | Phase 02: owner opens a test URL with VPN off and reports. |
| Workers Free / Queue consumer CPU in practice; GitHub Actions dispatch/schedule latency; GigaChat eligibility and reachability from runners | Needs accounts and measurement | Phase 02 (TQ10–TQ12, OWNER-A4) |
| Lenta terms of use on automation | Not located | Phase 02: locate and summarise; owner decides. |
| GigaChat context sizes, OAuth token lifetime, JSON-schema reliability in Russian | Not covered by fetched pages | Phase 07 evaluation. |

---

## Sources (accessed 2026-11-25)

Lenta
- Lenta homepage (headers, HTML): https://lenta.com/
- Lenta llms.txt (Integration API + MCP): https://lenta.com/llms.txt
- Lenta LLM info: https://lenta.com/llminfo/about.txt
- Lenta Integration API: https://integration.api.lenta.com (calls listed in §2.4)
- Lenta MCP server: https://mcp.lenta.com/mcp (`initialize`, `tools/list`)
- Lenta web client bundle: https://sitecdn.api.lenta.com/main-BEABWEXB.js (partially downloaded; identifiers quoted in §2.2)
- Third-party parser showing headers/cookies and `/api-gateway/v1/catalog/items`: https://github.com/KolManis/tt_cenozavr (main.go)
- Lenta personalised e-receipts (Upmetric): https://www.comnews.ru/digital-economy/content/230561/2023-12-05/2023-w49/1012/lenta-testiruet-personalizirovannye-elektronnye-cheki
- App Store listing (purchase history in app): https://apps.apple.com/ru/app/id1435905858

ФНС
- Мои чеки онлайн (Kontur, 2025-03-12): https://kontur.ru/articles/6021
- Мои чеки онлайн (Sovcombank journal): https://journal.sovcombank.ru/umnii-potrebitel/servis-moi-ceki-onlain

Cloudflare
- Browser Run limits: https://developers.cloudflare.com/browser-run/limits/
- Browser Run pricing: https://developers.cloudflare.com/browser-run/pricing/
- Rename + limits changelog: https://developers.cloudflare.com/changelog/post/2026-04-15-br-rename/
- Pricing introduction: https://developers.cloudflare.com/changelog/post/2025-07-28-br-pricing/
- Playwright + storageState in KV: https://developers.cloudflare.com/browser-run/playwright/
- Reuse sessions: https://developers.cloudflare.com/browser-run/features/reuse-sessions/
- D1 limits: https://developers.cloudflare.com/d1/platform/limits/
- D1 Time Travel: https://developers.cloudflare.com/d1/reference/time-travel/
- D1 transactions discussion: https://blog.cloudflare.com/whats-new-with-d1/
- Workers AI pricing: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Workers AI free-plan model changes: https://developers.cloudflare.com/changelog/post/2026-07-28-models-require-workers-paid/
- Workers limits (Free vs Paid): https://developers.cloudflare.com/workers/platform/limits/
- GitHub Actions included minutes: https://docs.github.com/en/billing/managing-billing-for-github-actions/about-billing-for-github-actions
- GitHub Actions `schedule` / `workflow_dispatch` (accessed 2026-11-26): https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows
- D1 Workers Binding API type conversion (accessed 2026-11-26): https://developers.cloudflare.com/d1/worker-api/
- D1 prepared statements (accessed 2026-11-26): https://developers.cloudflare.com/d1/worker-api/prepared-statements/
- D1 pricing / Free limit behaviour: https://developers.cloudflare.com/d1/platform/pricing/ ; enforcement from 2026-09-01: https://developers.cloudflare.com/changelog/post/2026-09-01-d1-free-tier-limit-enforcement/
- Queues pricing (Free availability) and limits (accessed 2026-11-26): https://developers.cloudflare.com/queues/platform/pricing/ ; https://developers.cloudflare.com/queues/platform/limits/
- Workers AI planned deprecations (2026-11-05; effective 2026-11-20): https://developers.cloudflare.com/changelog/post/2026-11-05-planned-model-deprecations/
- Workers AI model pages: https://developers.cloudflare.com/workers-ai/models/gemma-4-26b-a4b-it/ ; https://developers.cloudflare.com/workers-ai/models/glm-4.7-flash/
- GigaChat individual tariffs (page updated 2026-10-07, accessed 2026-11-26): https://developers.sber.ru/docs/ru/gigachat/tariffs/individual-tariffs
- Russian Trusted Root CA official source: https://www.gosuslugi.ru/crt
- Cloudflare platform pricing: https://www.cloudflare.com/plans.md

Russia network context
- Cloudflare statement on Russian ISP throttling (reported 2025-06-27): https://kod.ru/cloudflare-obiasnil-problemi-s-dostupom
- RKN recommendation about Cloudflare TLS ECH (2025-04-02): https://3dnews.ru/1120695/roskomnadzor-porekomendoval-otkazatsya-ot-ispolzovaniya-resheniya-cloudflare-narushayushchego-zakoni-rf
- GitHub access degradation (May 2026): https://meduza.io/en/news/2026/05/08/github-access-deteriorates-in-russia-as-internet-regulator-denies-blocking
- GitHub outage in Russia (2026-07-14): https://zoom.cnews.ru/soft/news/top/2026-07-14_rossiyane_poteryali_dostup/print

AI providers
- GigaChat tariffs for individuals (updated 2026-07-22): https://developers.sber.ru/docs/ru/gigachat/tariffs/individual-tariffs
- GigaChat limitations: https://developers.sber.ru/docs/ru/gigachat/limitations
- GigaChat structured output: https://developers.sber.ru/docs/ru/gigachat/guides/structured-output
- GigaChat certificates: https://developers.sber.ru/docs/ru/gigachat/certificates
- GigaChat individual agreement (Freemium terms): https://developers.sber.ru/docs/ru/policies/gigachat-agreement/individuals
- GigaChat models: https://developers.sber.ru/docs/ru/gigachat/models
- Yandex AI Studio pricing: https://aistudio.yandex.ru/docs/en/ai-studio/pricing ; YandexGPT 5.1 Pro price (press): https://habr.com/ru/articles/941508
- Groq rate limits: https://console.groq.com/docs/rate-limits ; Groq regions: https://community.groq.com/t/what-geographic-regions-does-groqcloud-serve/833
- Gemini API available regions: https://ai.google.dev/gemini-api/docs/available-regions.md.txt
- OpenAI supported countries: https://developers.openai.com/api/docs/supported-countries/index.html
- OpenRouter free limits: https://openrouter.zendesk.com/hc/en-us/articles/39501163636379 ; Russia payment block (Habr, May 2026): https://habr.com/ru/articles/1034012/
- DeepSeek pricing: https://api-docs.deepseek.com/quick_start/pricing/
- Alibaba Model Studio free quota: https://www.alibabacloud.com/help/en/model-studio/new-free-quota

Hosting
- Timeweb Cloud tariffs (conflicting prices across pages): https://timeweb.com/ru/services/vds/?i=19990 ; https://www.whtop.com/plans/timeweb.com/140380
