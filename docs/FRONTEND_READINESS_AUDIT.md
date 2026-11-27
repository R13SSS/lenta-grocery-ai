# Frontend readiness audit — Russian-accessible, presentation-quality

**Branch:** `phase-04/receipt-ingestion`  
**Date:** 2026-11-27  
**Scope:** Read-only source review of `apps/web/public/index.html`, `app.js`, `app.css`, `tokens.css`. iPhone automation and receipt synchronization are explicitly out of current scope.

This audit is based on source inspection, not a live-browser walkthrough. The items below are source-confirmed observations unless marked **QA required**.

## Priority 0 — Russia/VPN language and architecture
- **Confirmed UX copy defect:** service-unavailable screen tells the user to “проверь интернет или VPN”. That conflicts with the new requirement to work in Russia without VPN and should be removed/rewritten after backend migration is decided.
- **Architecture blocker:** boot calls both `/api/v1/health` and `/api/v1/me`; if both fail at network level, UI enters unavailable state. This is correct for current server architecture but prevents frontend-only host migration from being considered complete.
- **API coupling:** finance, basket, catalog, recipes, budget, profile, receipt detail, sync status, and authentication all call same-origin API endpoints. Static host alone cannot preserve these features.
- **Current server-state dependencies:** sessions, auth, ingest tokens, receipts, spending, budget, catalog, basket, recipe feed/preferences. A future local-first frontend needs explicit persistence migration and user-facing backup/restore.

## Priority 1 — Recipe UX and AI consumption
- **Confirmed generation dependency:** recipe feed is still designed around AI-generated recipe content and `aiConfigured`/daily call counters. AI unavailable or exhausted quota changes core recipe experience.
- **Confirmed auto-generation:** an empty feed automatically starts `loadMore`; this can make initial screen arrival trigger AI calls, rather than user choosing to generate. Current behavior should be replaced by curated static feed + deterministic ranking.
- **Confirmed prefetch:** when only a few cards remain, it starts generation in the background. This needs to disappear or be reworked in static dataset architecture.
- **Confirmed explanatory copy:** feed tells users that recipes are selected by AI and shows AI daily limits. This will become inaccurate and visually technical once recommendation logic is deterministic; replace with a user-oriented explanation (personalized by likes, purchases, promos).
- **Confirmed image approach:** recipe cards use image assets and cover behavior. Image availability, licensing, loading, missing-image and network-blocked states require real QA.

## Priority 2 — UX quality and behavior tests
### Shell/navigation
- Verify bottom navigation and desktop sidebar transition at 1024 px, active states, scroll restoration, safe-area padding, and routes.
- Verify deep links to finance month, receipt, recipe detail, catalog categories, basket, profile and analytics after authentication.
- Test unavailable/error states and retry; test login throttling/error messages.
### Catalog
- **QA required:** product search, filters/categories, promo price/old price, package/weight price units, images, empty results, pagination or load-more, and search state persistence.
- **QA required:** add/remove/quantity stepper interactions, rapid clicks, loading/busy state, and basket count badge consistency.
### Basket/budget
- **QA required:** quantity controls, weighted goods, subtotal updates, price unavailable state, clear-cart confirmation, budget form validation, save/cancel, month/default budget scopes, and budget/forecast semantics.
- Confirm all money remains integer kopecks, with no floating-point arithmetic.
### Finance/receipts
- **QA required:** month navigation, current month behavior, daily group ordering, receipt details, weighted quantity formatting, receipt line sums, and totals.
- Confirm “actual” totals remain sourced from imported receipts and estimates remain explicitly estimates.
### Recipe feed
- **QA required:** swipe thresholds, pointer cancel, keyboard ArrowLeft/ArrowRight/Enter, like/dislike persistence, saved list, rating changes, add-to-basket, ingredient availability, servings and totals.
- Check card stacking and image overlay contrast at small heights and desktop widths.
- Confirm feed doesn't run generation unexpectedly and has a proper no-network fallback.
### Accessibility and responsive layout
- Current source has `focus-visible`, reduced-motion handling, aria roles, touch-target styles and responsive grids. **QA required** for keyboard-only navigation, screen reader semantics, 320–360 px widths, 200% zoom, text overflow, and color contrast.
- **QA required:** visual regression screenshots at 320, 360, 390, 768, 1024, 1280 and 1440 widths; Android/iOS viewport and safe-area handling.

## Priority 3 — CSS maintainability
- `app.css` is approximately 47 KB and contains repeated/overlapping declarations, including multiple later overrides for recipe cover/hero, deck sizing, and stacked card depth. These are currently intentional or accumulated overrides, but make changes risky and complicate visual QA.
- Refactor only after baseline screenshots and interaction tests exist. Consolidate component sections so each recipe, product, navigation and responsive rule has one authoritative block. Do not remove overrides by guesswork.

## Recommended sequence
1. **Network-independent shell**: no VPN references, graceful offline state, frontend loads on static host.
2. **Local-first data layer**: IndexedDB service with migration/versioning, export/import, safe backup handling.
3. **Curated recipe library**: static validated recipes, metadata, deterministic matching, no request-time AI.
4. **API abstraction**: frontend screen logic calls services, not scattered endpoints; use feature-by-feature migration.
5. **Russian static-host proof**: deploy a tiny non-sensitive static test build to candidate host, test in Russia through mobile and 2 ISPs; do not move production or use a billing-enabled account.
6. **Visual polish + QA**: clean CSS, screenshots, interactions, accessibility and performance.

## Non-goals / safety gates
- No changes to `main`, production, secrets, account settings, or deployment.
- No iPhone, Scriptable, Shortcuts, widget, or receipt sync work in this iteration.
- No paid infrastructure, payment cards, post-pay, auto top-up, or paid AI fallback.
- No real user data in public test hosting.
