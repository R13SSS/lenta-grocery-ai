# DESIGN_IMPLEMENTATION — conformance to DESIGN_SYSTEM.md

| Field | Value |
|---|---|
| Spec | `docs/DESIGN_SYSTEM.md` + reference mockup `docs/design/reference-mockup.png` (owner, 2026-11-26 05:38 — "идеально как должно выглядеть") |
| Implemented in | Phase 03 — `apps/web/public/` (`tokens.css`, `app.css`, `icons.js`, `app.js`, `index.html`) |
| Verified | Headless Chrome at 360, 390 (iPhone, DPR 2) and 1280 px: no horizontal overflow, no console/page errors; screenshots in `docs/design/screenshots/` |

## Implemented

| Spec section | Implementation |
|---|---|
| §2 Colors, §3 radii/shadows, §4 type scale, §5 spacing, §11 motion | All as CSS custom properties in `tokens.css`; components use tokens only (no hard-coded colors in `app.css`) |
| §6 Navigation | Per the reference mockup: bottom bar with 4 tabs (Главная, Каталог, Корзина, Финансы); selected = yellow-filled icon + bold dark label; Рецепты and План reached from Home tiles; same nav becomes a left sidebar ≥ 1024 px; safe-area insets |
| §7 Components (Phase 03 subset) | AppHeader, BottomNavigation/DesktopSidebar (one component), PrimaryButton, SecondaryButton, IconButton, StatusBadge, SyncStatus card, EmptyState (regular + compact), ErrorState/notice, LoadingSkeleton, ConfirmationDialog, form field |
| §8.1 Home | Per the mockup: location (city from the owner's profile, D1 migration 0002), search field (opens Каталог), yellow hero banner with own vector illustration, «Ваши расходы за месяц» card (→ Финансы), quick tiles (Список покупок, Рецепты, План, Аналитика), «Рецепты для вас». Values the mockup shows as examples (24 850 ₽, −12 %, sparkline, carbonara) are **not** rendered until real data exists — «Нет данных» / placeholder instead (§12, §16.4) |
| §8.2–8.5 Recipes, Plan, Basket, Expenses | Screens exist with the spec's empty-state wording; no fake data |
| §8.7 Profile | Service state, session expiry, logout with confirmation dialog; no tokens/cookies shown |
| §11.3 Accessibility | `:focus-visible` ring, `aria-current` on nav, labelled controls, 44 px touch targets, `prefers-reduced-motion`, `aria-live` root, alerts with `role` |
| §12 Data trust | Sync card says «Не подключено» until Phase 04; no prices, totals or charts are invented |
| §14 States | Skeleton on boot, login errors, throttling message, service-unavailable state with valid retry |
| §15 Brand | Own mark: yellow rounded square with a geometric basket; no Lenta/Yandex assets |

## Intentional deviations (§18.9)

0. **Reference mockup takes precedence over §6.1/§2.3 where they differ:** 4 navigation tabs instead of 5 (Рецепты/План via Home tiles); page background white with light-gray secondary blocks (mockup) instead of light-gray page with white cards. «Акции» tile replaced by «План» until promotions data exists (Phase 06). The location label has no dropdown chevron until store selection exists. Recipe detail screen (mockup, right) will be implemented with real recipes (Phase 07).

1. **Font:** Inter is not bundled (no external font services; self-hosting adds weight). The stack falls back to the system UI font (SF Pro on iPhone). Can be added later as a self-hosted WOFF2.
2. **Icons:** drawn for this project in the Lucide style (24 px grid, 2 px stroke) instead of importing the Lucide package — there is no build step in Phase 03. One consistent family.
3. **Search** opens the Каталог screen (honest empty state) until catalog search exists; category chips omitted until there is data — §16.4 forbids non-functional controls.
4. **Empty states without an action button** where no real next action exists yet (Phase 03 has no data sources); they get one action as soon as the feature exists.
5. **Added tokens** `--color-{success,warning,danger,info}-on-soft` for text on soft semantic backgrounds: the spec's semantic colors on their soft backgrounds are 2.5–3.2:1, below WCAG AA; the added text tokens reach 5.6–6.2:1.
6. **Vanilla ES modules** for the Phase 03 shell; the React + Vite PWA from the architecture comes with the first data-heavy screens, reusing these tokens and component names.

## Conflict reported (owner decision)

`--color-text-secondary #777B84` on white = **4.24:1** and `--color-text-muted #A1A4AA` on white = **2.50:1** — below WCAG AA (4.5:1) for normal-size text, while §11.3/§17 require sufficient contrast. Kept as specified for now. Proposed resolution: darken `text-secondary` to `#6E727A` (≈ 4.8:1) and use `text-muted` only for ≥ 14 px metadata or non-essential text.

7. **Hero illustration colors** (bag, tomatoes, greens, bread) are illustration art in `app.css`, not UI tokens.

## Owner decision 2026-11-26 — Lenta visual language

The owner asked for the app to look "mostly like Lenta, with Yandex as the more modern reference" for the whole app. Tokens changed accordingly (`tokens.css`): primary brand blue `#003C96` (lenta.com CTA colour), sunflower accent `#FFC20E`, promo red `#EF4545` (prices and `−N%` pills), text `#111111`, white cards with `0 5px 15px rgba(0,0,0,.08)`. Prices in catalog cards use Lenta's format (kopecks as superscript, old price struck through with a red pill); weighed goods show the typical pack price and the price per kg, as on lenta.com. Spacing, rounded shapes and grid density follow Yandex Eda. Lenta's logo and fonts (Gilroy) are **not** copied — the app keeps its own mark and system fonts. This supersedes the yellow brand of DESIGN_SYSTEM.md §2.

