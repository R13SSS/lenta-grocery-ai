# Extension settings — local companion web UI

## Decision
All adjustable values that affect recipe recommendation, meal planning, servings, quantity scaling, basket summaries, pantry subtraction, and cost display are user-configurable through a dedicated local settings page. The main Lenta overlay stays lightweight and focused on choosing meals.

## Entry point and UX
- Extension popup/toolbar includes a **Settings** link/button that opens the extension's local settings page (an extension-owned page such as `settings.html`).
- This is a local mini-site packaged inside the extension. It runs offline and does not require an external hosting URL, account, server, or API.
- Settings page is a small responsive application with sections, explanatory helper text, defaults, reset-to-default, and save status.
- Settings are not scattered across the Lenta overlay. The overlay may offer quick controls for the current plan (e.g. servings), but all defaults and algorithm weights are edited in Settings.
- Store preferences locally in extension storage with schema version and migration support. Use `chrome.storage.local` (or compatible browser storage behind a small adapter); no cloud sync by default.

## Adjustable settings categories

### Recommendation weights
Expose only meaningful, user-understandable controls. Keep the underlying numeric weights and limits configurable rather than hardcoded in ranking:
- Explicit feedback: like, dislike, save, cooked, skip.
- User-selected preferred tags/cuisines.
- Learned preference influence / maximum learned weight.
- Preparation-time fit and slow-recipe penalty.
- Diversity preference (new cuisine/tag bonus and cap).
- Preference profile strength (how much learned signals influence scores).
- Optional minimum score / "show more variety" threshold if later validated.

Use sliders or numeric fields with bounded ranges and show plain-language explanations plus the effect direction. Avoid dumping technical implementation weights into the UI; present friendly labels, with an optional "advanced" subsection for exact values.

### Meal plan
- Meal slots count and slot labels (e.g., breakfast/lunch/dinner; user can rename/enable slots).
- Plan variety/diversity strength.
- Whether repeated recipes are allowed within a plan (default off).
- Time budget preference per meal or overall, with "no limit" supported.
- Plan days (single day first; multi-day later).

### Portions and quantities
- Default number of servings/person count.
- Portion scaling default and controls for individual recipes.
- Quantity display preference (original source quantity vs scaled).
- Units remain source-grounded. No implicit conversions unless a reviewed conversion system is added later.
- User may set household/person count; recipe serving scaling is applied only where parser can safely scale scalar quantities.

### Pantry
- Enable/disable subtracting pantry stock from basket.
- Pantry list editor (ingredient, amount, unit) with manual entries and edits.
- Conservative matching policy: only canonical ingredient IDs and exactly matching units/known quantities can subtract; mismatches stay visible as unresolved.
- Optional reminder to review pantry before generating a basket. Never auto-assume stock.

### Cost presentation
- Toggle cost hints on/off.
- Display provenance selector/filters: receipt-observed, store-observed, estimated, unknown.
- Show stale data warning and age threshold (user-adjustable, bounded).
- Do not let settings create price data. Missing price is **unknown**, never zero.
- Cost estimates should be informational; do not make health or budget assumptions.

### Data and privacy
- Local feedback/profile, preferences, and pantry data stay in local extension storage.
- Export/import settings as JSON for backup/transfer (exclude any page data unless explicitly included by user).
- Clear local profile/feedback/pantry action with confirmation.
- No telemetry, third-party analytics, remote AI, or paid services in the MVP.
- Avoid requesting broad host permissions. Settings page should not need Lenta access.

## Defaults and validation
- A documented defaults object is the single source of truth for initial values.
- Validate and clamp values on load; reject non-finite numbers, wrong types, and out-of-range values.
- Settings are versioned; migration functions convert old versions without losing data. Unknown keys are ignored safely.
- Reset to defaults must be scoped (one category or all) and clearly confirm before clearing personal feedback/pantry.
- Provide accessible labels, keyboard navigation, visible focus, and mobile-friendly controls.

## Architecture
- `apps/extension/src/settings/`: schema, defaults, validation, migration, storage adapter.
- `apps/extension/settings.html`: local mini-site entry point.
- `apps/extension/src/settings-ui/`: settings page UI and sections.
- Shared pure domain modules receive a validated settings snapshot as arguments; they do not read extension storage or browser APIs themselves.
- Settings UI may depend on extension storage through adapter, but domain packages must stay browser-independent.
- Main overlay reads the same validated settings snapshot; do not duplicate values or hardcode alternate defaults.
- Keep internal scoring representation separate from UI labels; settings map friendly labels to validated domain values.

## First implementation slice
1. Add typed settings schema/defaults/validation in a browser-independent package.
2. Add tests for default values, invalid input, bounds, migration, export/import.
3. Build local settings page skeleton with sections, saved/reset states.
4. Wire recipe ranking/planning/scaling to receive a settings snapshot.
5. Keep existing recommendation behavior as the initial default profile so introducing settings does not silently change current scoring.
