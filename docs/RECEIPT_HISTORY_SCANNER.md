# Receipt history import (local extension)

The receipt importer works in the user's logged-in Lenta browser session. All normalized receipt records remain in extension-local storage; nothing is uploaded to LGA servers.

## Import from Lenta

1. Load the unpacked extension from `apps/extension`.
2. Log in to Lenta in the same browser profile.
3. Open any page on lenta.com.
4. Click the floating **🧾 История покупок** control.
5. Press **Загрузить историю Ленты**. The importer requests the purchase list for the last 12 months and then retrieves each purchase's details.
6. Review the imported receipt candidates and click **Сохранить найденное** to confirm the import.
7. Use **Мои сохранённые** to view the local history or **Экспорт CSV** to export it.

## Verified Lenta API schema (HAR captured by the project owner)

- `GET /api-gateway/v1/purchases` with `startDate`, `endDate`, `operationType`, `limit`, `offset` returns `OrderList` summaries.
- `GET /api-gateway/v1/purchases/details?id=...` returns an `OrderList` with `OrderItemList`.
- Purchase summaries include the order identifier, date/time, and paid sum.
- Detail items include `Name`, `Price`, `PositionValue`, and `Quantity`. The normalizer stores names, line prices, unit prices, quantities, date and paid total; it does not persist the raw API payload or order identifier.
- Pagination uses a page size of 8 observed in the HAR and offsets until the page is shorter than that size, with a hard cap of 500 purchase summaries.
- Details are fetched with at most three concurrent requests.

## Local data handling

- Only normalized receipt candidates are stored in `chrome.storage.local`.
- Stable IDs are hashed; raw order IDs are not saved.
- Source URLs are stored without query strings.
- History is capped at 500 normalized receipts; candidates are capped at 500.
- Import remains a user-confirmed step (preview, then save).
- CSV export is generated locally by the browser.
- No receipt data, account tokens, profile data or full response payloads are sent to a server.

## Fallback scanner

The manual **Сканировать текущую страницу** function remains a heuristic fallback for pages containing visible receipt-like text. The direct API importer is the primary workflow; the fallback is not used as a substitute for the API import.
