# PROJECT_BRIEF — Lenta Grocery AI

| Field | Value |
|---|---|
| Document status | Phase 01 deliverable, version 1.3 (2026-11-26: strict 0 RUB/month confirmed). Describes **intended** product. Nothing here is implemented. |
| Date | 2026-11-25 (rev. 2026-11-26) |
| Owner | Product owner (user); technical partner: Claude (development only) |
| Related | TECHNICAL_FEASIBILITY.md, ARCHITECTURE_PROPOSAL.md, RISKS_AND_DECISIONS.md, IMPLEMENTATION_ROADMAP.md, OPEN_QUESTIONS.md |

## 1. Purpose

Lenta Grocery AI is a personal, cloud-hosted grocery, recipe-planning, price-tracking and expense-management application built around the Russian retail chain Lenta (lenta.com). It gives a single user (the product owner) one place to:

- see what was actually bought and actually paid (from Lenta purchase history, not manual entry);
- plan meals with an AI recipe assistant that learns preferences;
- turn chosen recipes into a realistic shopping list with an honest cost estimate;
- track monthly spending against a budget, including on an iPhone home-screen widget.

The project is **greenfield**. The older "Cart" (Корзина) project is out of scope: no code, data, architecture or repository is reused or touched.

## 2. User and context

- Single user, Saint Petersburg, shops mainly at the Lenta hypermarket on nab. Obvodnogo kanala 118 k7 (internal store id `46`, alias `ТК10`, observed via Lenta's public API and the user's account page).
- Scans the Lenta loyalty card (Карта №1) at checkout; receipts appear in the web account under "История покупок" (VERIFIED by screenshot of the user's own browser, 2026-11-25).
- Uses an iPhone (Scriptable widget) and a Windows PC. Russian is the UI language.
- Network context matters: some foreign services are throttled or region-restricted in Russia, and some foreign providers refuse Russian users (see TECHNICAL_FEASIBILITY.md §5).

## 3. Core user workflows

1. **Automatic receipt import.** After a store visit, the purchase appears in the app without any action, while the user's PC is off — typically within hours (measured in Phase 04; free schedulers give no guarantee).
2. **Re-authentication when needed.** If the Lenta session expires, the app tells the user (push/Telegram/e-mail — channel OPEN) and offers a short guided re-login (phone + SMS code typed by the user). No SMS bypass.
3. **Monthly spending.** The user opens the app or glances at the widget: spent this month, budget, remaining, forecast, current planned basket cost.
4. **Recipe discovery.** Swipe interface: like / reject / save / rate AI-generated recipes; preferences and dietary constraints are learned over time.
5. **Shopping list.** Select recipes → ingredients are merged, de-duplicated, pantry stock is subtracted, quantities are rounded up to real package sizes, alternatives are suggested, cost is estimated with explicit price provenance.
6. **Price history.** For any product, see actual paid prices over time (from receipts) separately from current catalog prices.

## 4. Functional requirements (summary)

| Area | Requirement | Priority |
|---|---|---|
| Lenta integration | Authenticate with the user's own account (phone + SMS), retrieve purchase list and receipt details, scheduled cloud sync, manual sync, historical backfill, dedup | Must |
| Receipts | Store original receipt data verbatim + parsed lines (qty, unit, unit price, discount, line total); reconcile totals; refunds | Must |
| Catalog & prices | Product search, store-specific current prices, promo vs regular price, package size; separate price-observation history | Must |
| Matching | Receipt line ↔ catalog product matching using identifiers first, never text similarity alone; explicit "uncertain" state requiring confirmation | Must |
| Expenses | Calendar-month totals in a configured time zone (default Europe/Moscow), budgets, planned vs actual, forecast | Must |
| Widget | Read-only API with revocable, scoped token for Scriptable | Must |
| AI recipes | Third-party AI (not Claude), schema-validated output, swipe feedback, preference learning | Should |
| Shopping lists | Merge, dedupe, pantry, package rounding, alternatives, cost estimate with provenance | Should |
| Pantry | Household inventory with manual edits and receipt-driven increments | Could |

## 5. Non-functional requirements

- **Cloud-only operation.** No dependency on the user's PC being on.
- **Financial integrity.** Integer minor units (kopecks); deterministic calculations; AI never produces authoritative money values; history is append-only with audited corrections.
- **Security.** Lenta tokens and API keys stored server-side, encrypted at rest, never in frontend, repo, or logs.
- **Graceful degradation.** AI outage or exhausted quota must not affect receipts, lists, budgets or the widget.
- **No silent paid usage.** Any paid API or paid infrastructure requires the owner's explicit approval.
- **Maintainability.** TypeScript, modular monolith, shared schemas, automated tests.
- **Accessibility from Russia.** Working without VPN is *desirable but not mandatory* (owner, 2026-11-25).

## 6. Constraints

- Development happens through the Claude chat interface; no local agent. Claude can run code and tests in its own cloud sandbox and can write to GitHub when a repository is provided.
- No official Lenta API for personal purchase history is known (the official open API covers catalog/stores only — see TECHNICAL_FEASIBILITY.md §2.4).
- Several popular AI APIs (Groq, Gemini API, OpenAI) do not serve Russia; OpenRouter blocks payments from Russia-associated accounts.
- **Budget: strict maximum 0 RUB/month for all services** (owner, 2026-11-26) — hosting, data, queues, AI, domains, notifications, backups, monitoring, CI/CD. No payment methods, trials or promotional credits. Free tiers are not guaranteed to stay free; exhaustion → degraded state, never paid.

## 7. Goals and success criteria (product level)

| Goal | Measurable criterion |
|---|---|
| Receipts arrive automatically | All in-store purchases imported or explicitly flagged, with the PC off, over a 14-day trial; the purchase→import delay distribution is **measured and reported** (no fixed SLA: free schedulers are not guaranteed) |
| Money is correct | Imported receipt totals reconcile to the kopeck with Lenta's displayed totals in 100 % of tested receipts; any mismatch is flagged, never silently "fixed" |
| Re-auth is rare and easy | Re-login needed no more than ~monthly (to be measured) and takes < 2 min |
| Widget works | Widget shows month spend / budget / remaining / forecast / basket within 3 s on mobile network |
| AI is optional | With AI disabled, all non-AI features work |

## 8. Out of scope (for now)

- Multi-user / family accounts (data model keeps `user_id` to allow it later).
- Online ordering or checkout automation on lenta.com.
- Other retail chains (architecture keeps the integration replaceable).
- The legacy "Cart" project.
