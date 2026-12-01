# Receipt history import (local extension)

The receipt importer runs inside the user's logged-in Lenta browser session. Normalized receipt records stay in extension-local storage; nothing is uploaded to LGA servers.

## Import from Lenta

1. Load the unpacked extension from `apps/extension`.
2. Log in to Lenta in the same browser profile.
3. Open **Личный кабинет → История покупок → Магазины** and wait for the purchase list to load. This lets the extension observe the SPA request headers needed by the authenticated API.
4. Open **🧾 История покупок** and press **Загрузить историю Ленты**.
5. The importer replays the list/detail API requests in the active page session, loads up to 500 purchases from the last 12 months, and requests details with at most three concurrent requests.
6. Review the detected receipt candidates and click **Сохранить найденное** to confirm the import.
7. Use **Мои сохранённые** to view local history or **Экспорт CSV** to export it.

If the extension says it needs session headers, return to **История покупок → Магазины**, allow the list to load, and retry. A plain cookie-only fetch is insufficient for these endpoints (HTTP 400 was observed).

## Verified Lenta API schema (HAR captured by the project owner)

- `GET /api-gateway/v1/purchases` with `startDate`, `endDate`, `operationType`, `limit`, `offset` returns `OrderList` summaries.
- `GET /api-gateway/v1/purchases/details?id=...` returns an `OrderList` containing purchase header fields and `OrderItemList`.
- Purchase summaries include `Id`, date/time, store, and `PaySum`.
- Detail items include `Id` (catalog product ID), `Name`, `Quantity`, `Price`, and `PositionValue`.
- Amounts are decimal rubles in JSON. `PositionValue` is the authoritative paid line total; `Price` is the unit price. For weighed items, rounded `Quantity` can differ from `Price × Quantity`.
- SPA request headers (including dynamic session/device headers) are observed from the authenticated history page and kept in page memory only. They are never saved in extension storage or sent to LGA servers.
- Pagination uses a page size of 8, up to 500 purchases; details are fetched with at most three concurrent requests.

## Local data handling

- Only normalized receipt candidates are stored in `chrome.storage.local`.
- Stable IDs are hashed; raw order IDs are not saved.
- Catalog product IDs are retained for future exact product matching.
- Source URLs are stored without query strings.
- History and candidates are capped at 500 receipts.
- Import remains a user-confirmed step (preview, then save).
- CSV export is generated locally by the browser.
- No receipt data, account tokens, profile data or full response payloads are sent to a server.

## Fallback scanner

The manual **Сканировать текущую страницу** function remains a heuristic fallback for pages containing visible receipt-like text. The authenticated API importer is the primary workflow; fallback parsing is not a substitute for the API import.
