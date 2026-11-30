# Browser extension prototype

## Two settings layers

### User preferences — inside lenta.com
The injected companion panel on `https://www.lenta.com/*` opens from a floating **«Подбор рецептов»** button. It is designed for ordinary shoppers:
- servings/household size;
- number of meal ideas;
- preferred maximum cooking time;
- pantry consideration;
- cost display;
- comma-separated ingredient exclusions.

These values use the separate local storage key `lgaUserSettings`. They are not algorithm tuning knobs.

### Developer controls — extension options
The extension popup opens the separate **developer settings** page. These are test/algorithm controls, not user-facing preferences:
- scoring weights and feedback strength;
- diversity strength;
- experimental algorithm coefficients;
- local JSON import/export and reset.

Stored under `lgaDevSettings`. Legacy `lgaSettings` data is migrated on load.

## Load in Chromium-based browsers
1. Open `chrome://extensions` (or equivalent).
2. Enable Developer mode.
3. Choose **Load unpacked** and select `apps/extension`.
4. Visit `https://www.lenta.com/`; use the floating **«Подбор рецептов»** button.
5. The popup links to the developer-only options page.

## Current implementation status
- Manifest V3 extension shell.
- User-facing preference drawer injected on Lenta and isolated in a closed Shadow DOM.
- Separate local storage keys for shopper preferences and developer settings.
- Advanced developer settings page, local save/reset, JSON backup/import.
- Settings model validation and recipe-core config adapter.
- Recipe scoring accepts configurable feedback weights, learning strength and diversity.

**The user preference drawer currently saves settings but the recipe recommendation flow has not yet been connected to read/apply them.** No recipe cards or recommendation UI are included in this overlay slice yet.

## Privacy and permissions
- Local `chrome.storage.local` only; no server or analytics.
- Host access limited to `https://www.lenta.com/*`.
- No remote AI or paid API usage.
