# Browser extension prototype

This is the first local UI scaffold for the planned Lenta companion extension.

## Load in Chromium-based browsers
1. Open `chrome://extensions` (or the equivalent extensions page in your browser).
2. Enable Developer mode.
3. Choose **Load unpacked** and select this `apps/extension` directory.
4. Open the extension popup and choose **Настройки рекомендаций**.

The extension page and settings mini-site are local packaged files. Settings use `chrome.storage.local`; no remote hosting is required.

## Current slice
- Manifest V3 shell and extension popup.
- Offline settings mini-site with a small responsive layout.
- Settings model with bounded numeric values and safe defaults.
- Save/reset controls and local storage persistence.
- Settings validation unit tests and adapter mapping into the recipe-core configuration contract.\n- Core recipe ranking now accepts configurable feedback weights, learning strength and time-fit bonuses; meal-plan diversity can be set to zero or adjusted. Defaults preserve the previous ranking behavior.\n- JSON settings import/export.

## Important status
The settings controls are currently a **configuration prototype**. They persist settings locally, The settings model now maps feedback weights, learned-profile strength and diversity strength into the recipe-core config shape. The extension still does not load recipe data or apply the saved config to the on-site overlay automatically; that integration remains next. Those integrations will be done incrementally after the domain settings contract is established.

## Privacy and permissions
- Requested permission: local extension storage.
- Host access is scoped to `https://www.lenta.com/*` for the future site overlay.
- The settings page itself does not need access to Lenta.
- No analytics, cloud profile, remote AI, or paid API.
- Settings values remain in browser-local extension storage.
