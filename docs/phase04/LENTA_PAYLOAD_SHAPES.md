# LENTA_PAYLOAD_SHAPES — captured 2026-11-26

| Field | Value |
|---|---|
| Source | Owner's logged-in Chrome, `lenta.com/my-account/order/`, same-origin requests (owner consent 2026-11-26, Phase 04) |
| Sample | 32 in-store receipts (2026-09 … 2026-11), 186 lines, 2 store formats |
| Rule | Only keys, value types and number formats were extracted. No product names, amounts, ids, card numbers or tokens left the page; test fixtures are synthetic (`@lga/lenta-receipts/testing`). |

## List item — `GET /api-gateway/v1/purchases` → `OrderList[]`

| Key | Type / format |
|---|---|
| `Id` | string `\d+/\d+/\d+/\d+` (e.g. 2+2+3+3 or 4+1+2+1 digits); unique in sample |
| `PavilionOrderId` | equals `Id` (32/32) |
| `DeliveryDate` | `YYYY-MM-DD` — **UTC date** of the purchase (see below) |
| `DeliveryDateTime` | `YYYY-MM-DDTHH:MM:SSZ` — Moscow wall clock, fake `Z`; seconds present |
| `DeliveryStoreTitle`, `DeliveryAddress` | text |
| `PaySum`, `Saving`, `SavingLenta` | JSON number, 0–2 decimals (int / dec1 / dec2) |
| `Loyalty.Applied`, `Loyalty.Points` | JSON number, 0–2 decimals (Applied > 0 in 1/32) |
| `Stamps.DebitedStamps`, `Stamps.ReceivedStamps` | int |
| `MarketType` | `HM` \| `SM` |
| `StoreType` | `hypermarket` \| `supermarket` |

No `TotalPrice` in the list. Guest request (empty `SessionToken`) → `200 { OrderList: [] }`.

## Details — `GET /api-gateway/v1/purchases/details?id=<Id>` → `{ OrderList: [one] }`

No `Id` inside the details object. Keys: `AssemblyCost` (int, 0), `DeliveryAddress`, `DeliveryDate`, `DeliveryDateTime`, `DeliveryPrice` (int, 0), `DeliveryStoreTitle`, `GoodsCount` (int, **never** equals the number of lines), `Loyalty{…}`, `MarketType`, `OrderItemList[]`, `PaySum`, `Saving`, `SavingLenta`, `Stamps{…}`, `StoreType`, `TotalNds` (dec ≤ 2), `TotalPrice` (**float artefacts**, e.g. 5 decimals `…41998`).

### `OrderItemList[]`

| Key | Type / format |
|---|---|
| `Id` | string of 5–6 digits (catalog product id); repeats within a receipt (5/32 receipts) |
| `Name` | text |
| `FlagWeightGood` | string `"0"` \| `"1"` |
| `Quantity` | int, or 2 decimals for weighed goods (kg) |
| `Price`, `PriceWeight` | number ≤ 2 decimals; equal on every line in the sample |
| `PositionValue` | number ≤ 2 decimals — authoritative line total |
| `ImageSmallUrl` | https URL or empty string |
| `IsInFavorite` | boolean |

## Verified relations

| Relation | Result |
|---|---|
| Σ `PositionValue` = `PaySum` (kopecks) | 32/32 |
| `TotalPrice − Saving = PaySum` (after rounding `TotalPrice`) | 32/32 |
| List vs details: `PaySum`, `DeliveryDateTime`, `DeliveryDate` equal | 32/32 |
| Piece lines: `PositionValue = Quantity × Price` (±1 kop) | 176/176 |
| Weighed lines: `PositionValue ≈ Quantity × PriceWeight`, deviation ≤ 0.5 % (scale weight vs quantity rounded to 0.01 kg) | 10/10 within bound, 1/10 exact |
| Negative amounts or quantities | 0 |
| `DeliveryDate` = date part of `DeliveryDateTime` | 24/32 — all 8 exceptions have times 00:16–02:46 and `DeliveryDate` one day earlier |
| `DeliveryDate` = UTC date of `DeliveryDateTime` read as Moscow time | **32/32** |
| Lenta UI time = wall-clock part of `DeliveryDateTime` (not +3 h) | 8/8 visible rows |

Conclusion: the purchase instant is `DeliveryDateTime` interpreted in Europe/Moscow; `DeliveryDate` is its UTC date. The Phase 03 invariant (`DeliveryDate` = stamp date) was wrong for night purchases and was corrected in `@lga/lenta-time`.

## Open

Refund representation (no sample yet), per-line discounts (not observed), meaning of `Loyalty.Applied` for "money actually paid" (PaySum includes the point-paid part, since Σ lines = PaySum). Totals currently use `PaySum`.
