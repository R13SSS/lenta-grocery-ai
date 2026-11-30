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
- local JSON import/export and reset.

Stored under `lgaDevSettings`. Legacy `lgaSettings` data is migrated on load.

The demo settings page is meant to illustrate the breadth of configuration and connection points. In the future Lenta integration, supported providers/connectors and settings should be wired into Lenta's existing infrastructure and internal tools—not depend on a separate page or settings website.

## Load in Chromium-based browsers
1. Open `chrome://extensions` (or equivalent).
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

**User preferences are currently stored but not applied to recipe recommendations.** The current overlay is a preferences drawer only; recipe cards and recommendation generation are the next integration layer.

## Integration-friendly boundaries
- The recipe core is independent of extension APIs and Lenta DOM.
- Configuration is validated and passed into core as a snapshot; core does not read extension storage.
- Data/provider connectors should be replaceable adapters. Selection/parameters are configuration when an adapter already exists; new adapters/capabilities require implementation.
- Commercial integration should replace extension storage, page scraping and extension settings with Lenta-native services/APIs and configuration systems.

## Privacy and permissions
- Local `chrome.storage.local` only; no server or analytics.
- Host access limited to `https://www.lenta.com/*`.
- No remote AI or paid API usage.
