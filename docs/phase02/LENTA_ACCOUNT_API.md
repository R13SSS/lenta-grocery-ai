# LENTA_ACCOUNT_API — Lenta Grocery AI (Phase 02)

| Field | Value |
|---|---|
| Date | 2026-11-26 |
| Sources | Phase 01 capture (owner's browser), Phase 02 cloud probes, in-page test in the owner's Chrome (consent 04:29 MSK), iPhone Scriptable runs |
| Rule | Sanitized information only — no cookie/token values, account ids or receipt contents |

## 1. Endpoints

| | Purchase list | Receipt details |
|---|---|---|
| Method / path | `GET https://lenta.com/api-gateway/v1/purchases` | `GET https://lenta.com/api-gateway/v1/purchases/details` |
| Query | `startDate`, `endDate` (YYYY-MM-DD), `operationType=all`, `limit`, `offset` | `id=<store>/<n>/<n>/<n>` (URL-encoded) |
| Pagination | `offset += limit` until empty `OrderList` | n/a |
| Response | `{ OrderList: [ { Id, DeliveryDate, DeliveryDateTime, DeliveryStoreTitle, PaySum, Saving, Loyalty{…}, … } ] }` | `{ OrderList: [ { …, TotalPrice, TotalNds, GoodsCount, OrderItemList: [ { Id, Name, Quantity, Price, PriceWeight, PositionValue, FlagWeightGood, … } ] } ] }` |
| UI page | `https://lenta.com/my-account/order/` (tab «Магазины») | per-purchase pages |

## 2. Request characteristics

| Characteristic | Finding | Status |
|---|---|---|
| httpOnly passport cookies | Sent automatically by the browser for same-origin calls | VERIFIED |
| Header origins (site's own request) | `Deviceid`/`X-Device-ID` ← cookie `Utk_DvcGuid`; `X-Domain` ← cookie `App_Cache_CitySlug`; `Experiments` ← localStorage `GrowthBook_Cookie_Experiments`; `X-Query-Host` ← derived from localStorage `GrowthBook_Keys`; `SessionToken` ← cookie `Utk_SessionToken`; `X-User-Session-Id` ← cookie `UserSessionId`; constants `App-Version: 0.0.2`, `Client: angular_web_0.0.2`, `X-Retail-Brand: lo`, `X-Platform: omniweb`, `X-Delivery-Mode: shop`, `X-Device-OS: Web`, `X-Device-Web-Platform: desktop_web`, empty `X-Organization-Id`; random tracing headers | VERIFIED |
| **Minimal working set (same-origin)** | `Accept`, `SessionToken`, `X-User-Session-Id`, `Deviceid`, `X-Retail-Brand: lo`, `X-Platform: omniweb`, `Client: angular_web_0.0.2`, `App-Version: 0.0.2` → list 200, details 200 (Chrome and iPhone) | **VERIFIED** |
| No session token | 200 with empty `OrderList` (guest) | VERIFIED |
| Cookies only, no SPA headers | 400 | VERIFIED (Phase 01) |
| Qrator | All non-browser cloud requests → 401 JS challenge | VERIFIED |
| Session token source | Front-end code: token comes from cookie or server-side rendering (`SSR_SESSION_TOKEN`), no separate token endpoint found. Fetching HTML `/` to re-create it is implemented on the iPhone but not yet exercised | PROBABLE |

## 3. Data structure observations (32 receipts, Phase 01)

- Σ `PositionValue` = `PaySum` (32/32); `TotalPrice − Saving = PaySum` (32/32).
- Line `Id` = catalog product id (4/4 checked).
- Weighed `Quantity` rounded to 0.01 kg → `PositionValue` authoritative.
- Money: JSON decimals in rubles → integer kopecks by string parsing.
- `DeliveryDateTime` is Moscow wall-clock despite `Z`.
- Not observed: refunds, per-line discounts, fiscal ids, history before 2026-09-09.

## 4. Limitations

| Limitation | Status |
|---|---|
| Cloud access to account API | BLOCKED (Qrator) |
| Server-side session lifetime | Owner: ~1 month; not measured |
| Refunds, `Id` uniqueness, history retention, terms of use | UNKNOWN |

## 5. Public Integration API (works from the cloud)

`https://integration.api.lenta.com`, no auth. Product keys: `categoryId, count, dimensions, features, id, images, name, prices, saleLimit, slug, storeId, weight`; `prices`: `cost, costRegular, isLoyaltyCardPrice, isPromoactionPrice, price, priceRegular`.
