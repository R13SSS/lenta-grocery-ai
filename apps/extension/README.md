# Browser extension prototype

## Role: private demo shell

This extension temporarily overlays a lightweight Lenta Grocery AI experience on the real lenta.com website so the product can be demonstrated in context. It is not a standalone store, public release, or long-term host architecture.

After commercial handoff, the extension is intended to be removed and the product core integrated into Lenta's native website/application. Lenta's own components, internal settings/configuration tools, feature flags, service connections and APIs should then replace extension-only wiring.

## Two settings surfaces in the demo

### Shopper preferences — inside lenta.com
The injected companion panel contains demo shopper controls such as:
- servings/household size;
- number of meal ideas;
- preferred maximum cooking time;
- pantry consideration;
- cost display;
- ingredient exclusions.

These are local demo preferences under `lgaUserSettings`. They are intended to be wired to the recommendation experience as implementation progresses.

### Temporary developer controls — extension options
The extension popup opens a private developer settings page. This is a demonstration-only control surface, not a permanent admin console that Lenta must keep. It currently exposes:
- algorithm weights and learning strength;
- diversity strength;
- AI interaction mode: conversational or background;
- local JSON import/export and reset.

Stored under `lgaDevSettings`. Legacy `lgaSettings` data is migrated on load. The AI mode is stored and exposed by the runtime; it does not pretend that the conversational UI or provider integration already exists.

The demo settings page is meant to illustrate the breadth of configuration and connection points. In the future Lenta integration, supported providers/connectors and settings should be wired into Lenta's existing infrastructure and internal tools—not depend on a separate page or settings website.

## Build and load in Chromium-based browsers
1. From the repository root, run `npm ci --no-audit --no-fund` and `npm run build:extension-domain` to generate the shared recipe-core bundle (the build has no runtime/network dependency).\n2. Open `chrome://extensions` (or equivalent).
2. Enable Developer mode.
3. Choose **Load unpacked** and select `apps/extension`.
4. Visit `https://www.lenta.com/`; use the floating **«Подбор рецептов»** button.
5. The popup links to the temporary developer options page.

## Current implementation status
- Manifest V3 extension shell.
- User-facing preference drawer injected on Lenta and isolated in a closed Shadow DOM.
- Separate local storage keys for shopper preferences and developer settings.
- Private developer settings page, local save/reset, JSON backup/import.
- Settings model validation and recipe-core config adapter.
- Recipe scoring accepts configurable feedback weights, learning strength and diversity.
- AI interaction mode is persisted and validated; runtime can read the selected mode.
- Demo recipe cards display source-backed ingredients and instructions for three recipes.
- Local feedback is persisted separately under `lgaRecipeFeedback` and used to adjust card order or hide disliked cards.
- Ingredient exclusion settings filter the demo recipe cards by matching text.
- Recipe detail modal and mobile swipe navigation.

**Recipe cards and interactions are now part of the demo shell.** The overlay shows a small curated recipe set with images, ingredient lists, step-by-step details, original Lenta links, swipe navigation, local like/dislike/save/cooked actions, and ingredient-exclusion filtering. Feedback affects deterministic domain ranking and disliked items are hidden. The recipe data set is still deliberately small and curated; this is not yet the full exported corpus. Cooking-time filtering, pantry deduction, portion scaling, price estimates, and real basket connections are not yet wired to these cards.

## Integration-friendly boundaries
- The recipe core is independent of extension APIs and Lenta DOM.
- Configuration is validated and passed into core as a snapshot; core does not read extension storage.
- Data/provider connectors should be replaceable adapters. Selection/parameters are configuration when an adapter already exists; new adapters/capabilities require implementation.
- Commercial integration should replace extension storage, page scraping and extension settings with Lenta-native services/APIs and configuration systems.

## Privacy and permissions
- Local `chrome.storage.local` only; no server or analytics.
- Host access limited to `https://www.lenta.com/*`.
- No remote AI or paid API usage.

## Offline-first runtime and diagnostics

The extension must remain fully usable when no neural-network provider is configured. AI is an optional adapter, never a prerequisite for recipe browsing, filtering, feedback, deterministic recommendation, meal planning, or basket calculations. The default runtime mode is local and reports `AI_NOT_CONFIGURED` as a normal configuration state—not as a failure of the product.

When an AI adapter is later connected, it must be invoked only as an optional enhancement. Provider timeout, network failure, invalid response, or unavailable configuration must be caught and recorded as a structured diagnostic event; the local implementation remains the fallback. No API key, paid endpoint, or provider is assumed by the current extension.

The content scripts load:
- `diagnostics.js`: bounded local log (latest 200 events), timestamps, severity, stable error codes, details and stack traces where available.
- `runtime.js`: explicit local-first execution boundary, optional AI adapter fallback, and selected interaction-mode accessor.

Open **Настройки разработчика → Взаимодействие с нейросетью** to choose conversational or background presentation. The conversational interface and provider adapter are not implemented yet; the setting is groundwork for those features. Open **Диагностика** to inspect, refresh, or clear the local journal. Important codes include `LOCAL_ENGINE_READY`, `DIAGNOSTICS_READY`, `AI_NOT_CONFIGURED`, `AI_PROVIDER_FAILED`, `LOCAL_ENGINE_MISSING`, and overlay/storage failures. Diagnostic entries stay in `chrome.storage.local`; they are not uploaded.

This establishes the runtime and observability boundary. The current three-card overlay remains a curated demo; the full recipe corpus and production recommendation pipeline still need to be connected to the deterministic core.


## AI interaction contracts

`ai-orchestrator.js` is loaded after the local runtime and before the page overlay. It provides two separate entry points without making the AI provider a dependency:

- `LgaAIOrchestrator.sendMessage(...)` is available only in conversational mode. It sends the current user message, bounded local conversation history (up to 40 messages), and caller-supplied product context to an injected provider adapter. Conversation history is kept in extension-local storage and can be cleared by conversation ID. If no adapter exists or it fails, the method returns an explicit status and a truthful fallback message; it does not fabricate an AI answer.
- `LgaAIOrchestrator.runBackground(...)` is available in background mode. It runs the deterministic local task first, then optionally requests AI analysis of the input and local result. Provider absence/failure leaves the local result intact.

Provider adapter contract (to be implemented when the user selects and supplies a provider):

```js
globalThis.LgaAIProvider = {
  async complete({ task, payload }) {
    // task: "conversation" | "background_analysis"
    // Return a structured object matching the task contract.
  }
};
```

Conversation responses must be objects with a non-empty `message` and optional `proposals`. Background responses may contain `preferenceHints` and an `explanation`. Suggestions are restricted to a small allowlist and length-limited. They are never applied directly: the caller must supply a local `validateProposal` function, and only proposals explicitly accepted by that function are returned as validated. The orchestrator does not change ingredient mappings, recipe source data, prices, quantities, hard exclusions, or shopping-cart state.

The orchestrator is an integration boundary, not a connected AI provider or finished conversational product integration. The overlay supplies demo recipe and preference context for the chat; production integrations must supply a deterministic local task and a validator backed by the domain core. No remote endpoint or paid usage is configured.


### Chat overlay

The site overlay now includes an AI conversation tab in conversational mode. It provides a message composer, starter prompts, locally persisted conversation history, and passes the current demo recipe catalogue, shopper preferences, and feedback as context to the orchestrator. In background mode the chat tab is hidden and the user continues to see recipe selections only. The mode is read from the developer settings store.

The UI does not fabricate answers when the provider is absent: it shows an explicit explanation that AI is not connected while the recipe experience remains available. A real provider adapter must still be supplied as `globalThis.LgaAIProvider.complete`. Provider-side conversation output is not treated as an applied menu edit; only locally validated proposals are surfaced, and even those require a separate user-confirmation/application flow that has not yet been implemented.


## Receipt history scanner (experimental)

A local-only scanner button **🧾 История покупок** is now injected separately from the recipe drawer. It observes bounded same-origin JSON responses whose URLs look like receipt/order/purchase history and scans visible receipt text when the user presses the scan button. Only normalized receipt candidates are stored; raw response payloads are not persisted. Review candidates and explicitly import them into `lgaReceiptHistory`. No receipt data is uploaded.


See [receipt scanner guide](../../docs/RECEIPT_HISTORY_SCANNER.md) for limitations and how to test it. Lenta's live API schema and endpoint names remain unverified; this is a compatibility probe, not a confirmed API integration.
