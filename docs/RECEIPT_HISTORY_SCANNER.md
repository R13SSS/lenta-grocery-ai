# Receipt history scanner (local extension test)

The scanner is an early integration experiment intended for a logged-in Lenta browser session. It does **not** upload receipt data.

## How to try it

1. Load the unpacked extension from `apps/extension`.
2. Log in to Lenta in the same browser profile.
3. Navigate to the site's purchase-history/receipt pages. Keep the extension enabled while opening receipts so the MAIN-world hook can observe matching same-origin JSON fetch/XHR responses.
4. Open **🧾 История покупок** from the extension floating button.
5. Press **Сканировать текущую страницу** to inspect visible text. JSON responses with receipt/order-like endpoint names are processed automatically into normalized candidate records.
6. Review candidate receipts, then explicitly press **Сохранить найденное**. Data is saved to local browser extension storage only.

## Current limitations

- Lenta's live receipt/history API structure and endpoint names are not verified in this codebase. This build uses conservative URL and data-shape heuristics and may find nothing until the user opens a matching history/receipt page.
- Visible-page parsing is a heuristic; it requires receipt-related words and multiple product-like price lines. No unsupported guesses are auto-imported.
- The scanner currently extracts product name, item price, optional quantity/unit, date and total when those fields are present. Numeric prices are treated as rubles and converted to integer kopecks.
- No server transfer, account tokens, personal profile data or full response payload is persisted. Source URLs are stored without query strings.
- Import is explicit (preview then save); duplicates are keyed deterministically. Local history is capped at 500 receipts and detected candidates at 100.
- Because this is a prototype, validate the imported preview against the original receipt before using it for budgeting or nutritional calculations.

The session hook is limited to same-origin JSON fetch/XHR whose URL contains receipt/order/purchase/history-like terms. It only forwards a bounded response to the isolated extension parser, which stores normalized candidate receipt records. This is a compatibility probe, not an official Lenta API integration.
