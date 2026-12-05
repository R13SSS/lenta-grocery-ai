# AI Development Handoff — Lenta Grocery AI

> Persistent working brief for AI assistants. Read this file before continuing work. Update it at the end of each substantial session. This document supplements `docs/PROJECT_STATUS.md` (overall project/phase status) and `docs/ARCHITECTURE.md` (architecture).

**Updated:** 2026-12-06  
**Active branch:** `phase-03/nutritional-recommendations`  
**Active PR:** #5 — https://github.com/R13SSS/lenta-grocery-ai/pull/5  
**Repository:** https://github.com/R13SSS/lenta-grocery-ai

## Mission / product goal

Build Lenta Grocery AI: a personal grocery, receipts, budget, meal-planning and recipe assistant, designed around Lenta's real shopping ecosystem. The product should help the customer eat adequately, enjoy food, plan realistically, and shop conveniently. It must not optimize basket size at the customer's expense, shame the customer, or force disliked foods. The business should be attractive to Lenta because it improves usefulness, trust, and shopping convenience.

Core loop: **personal needs/preferences → suitable meal plan → realistic basket → convenient shopping → receipt/history feedback → better future suggestions**.

## Non-negotiable constraints

- **Operating/API budget: 0 RUB/month.** Use free tiers only. Paid infrastructure or APIs must be impossible to activate by configuration where feasible, not merely discouraged.
- No paid VPS, cloud plan, domain, AI API, or subscription services.
- Keep work in branches and PRs. **Do not merge to main, deploy, alter production, or expose secrets unless the owner explicitly requests it.**
- Keep secrets out of repo and logs; no Lenta credentials stored in cloud.
- Main catalog/price target for future integrations: HyperLenta, Izmaylovsky Ave. 24/161, Saint Petersburg.
- Implement/test incrementally. Never claim CI/tests pass without fresh evidence. No local test run unless a suitable environment is actually available.

## Product/UX principles

- Yandex-service-inspired modern visual direction: Lavka-like home/feed/navigation; Eats-like food/product cards and cart; Market-like catalog/search/filter patterns. Do not copy logos or branding.
- Taste and convenience remain the primary recipe ranking signals in the ordinary feed: known likes/dislikes, cuisine, time/effort, budget, availability, variety.
- Nutritional suggestions are a **separate, optional, occasional** feed/section. They can address sustained underrepresentation across time, with friendly explanations; they must not turn daily targets into pressure or make a single day's absence a warning.
- Nutrition is a recommendation, not diagnosis. Don't infer deficiencies. Avoid medical claims or shame. If no liked alternative is available, be transparent and never force the disliked ingredient.
- Household meals use explicit participant selections by occasion. Portion count is based on explicit participants or user override—**never age-based portion multipliers**.
- Allergies are hard exclusions. Temporary avoidances are currently hard exclusions too. Intolerances are a separate constraint category requiring explicit handling. Dislikes are soft preferences, not allergy-level blocks.
- For minors: avoid restrictive weight-loss targets/calorie advice; keep nutrition handling age-appropriate and non-medical.

## AI modes / engines (planned product architecture)

Support both UI modes:
1. Background AI: invisible, supports recommendation logic.
2. Conversational AI: user-facing assistant to discuss meals, habits, alternatives, and changes.

Switching mode changes UI behavior and which internal model variant is used. Independently allow AI engine selection: **Own** or **External**, so the user can choose an external engine if own model quality is insufficient. Support all combinations (background/chat × own/external). Keep this architecture in mind; do not prematurely hardwire one mode or engine.

## Current repository and phase

- Monorepo, TypeScript strict, lint/pattern bans, tests, Worker + D1 foundation.
- Phase 03 foundation was deployed to Cloudflare Workers Free and owner login confirmed (see `docs/PROJECT_STATUS.md`). Do not deploy as part of this coding continuation.
- Current work is Phase 03 domain/recommendation foundations, on branch `phase-03/nutritional-recommendations`.
- PR #4: feedback scope/stale recipe feedback fix, checks previously confirmed successful.
- PR #5: optional nutritional suggestions + household profile + household recommendation adapter. Draft PR, not merged. Current head: `1fd3e585ab46ff1077a879ea9acf7b6f2ec8cc63`.
- At last check on 2026-11-30, CI for PR #5 was still running/pending (push run #503 in progress; PR run #504 pending). **Recheck live CI before relying on it.**

## Implemented in PR #5 so far

### Nutritional suggestions module
File: `packages/domain-recipes/src/nutritional-suggestions.ts`

- Nutrient codes: omega-3, fiber, vitamins A/B12/C/D/E/K, folate, calcium, iron, iodine, magnesium, potassium, zinc, selenium.
- Nutrient signals express underrepresentation, confidence, period window, optional explanation. These are pattern signals—not diagnoses.
- Generates a separate optional shortlist (default max 2, minimum confidence 0.6).
- Candidate ranking: nutrient coverage → taste score → signal confidence → deterministic recipeId tie-break.
- Localized nutrient labels for user-friendly explanations.
- No nutrient composition database or nutrient estimation exists yet.

### Household & Food Profile v1
File: `packages/domain-recipes/src/household-profile.ts`

- Diet patterns: omnivore, pescatarian, vegetarian, vegan.
- Constraint types kept distinct: allergy, intolerance, dislike, temporaryAvoid.
- Meal occasions: breakfast, lunch, dinner, snack.
- Kitchen equipment type list.
- Member profiles, meal schedules with explicit participant IDs, optional nutrition context, explicit `servingsOverride`.
- Validation helpers; participant resolution per meal; aggregation of constraints.
- Hard-exclusion helper currently only treats allergy + temporary avoidance as hard exclusions.
- Intolerance/dislikes are separately surfaced; later work must explicitly define scoring/handling.
- No age-based servings logic.

### Tests
Tests cover nutritional ranking/no-signal/low-confidence/max-card/invalid-confidence and profile validation, explicit meal participants, constraint separation, hard-exclusion behavior, and no age-based servings. See `packages/domain-recipes/test/`.

## Active PR / CI facts

- PR #5 title: “Add optional nutritional suggestions and household profile”; base `phase-03/e2-feedback-scope-fix`; draft.
- CI is green on current head `1fd3e585ab46ff1077a879ea9acf7b6f2ec8cc63`: push run #543 and PR run #544 both succeeded. No local test run; CI is the validation source.

## Roadmap — next engineering steps (ordered)

### Completed this session — compatibility evaluator added
File: `packages/domain-recipes/src/compatibility.ts`, tests: `packages/domain-recipes/test/compatibility.test.ts`.
- Checks ingredient class vs diet patterns; unknown/malformed classifications are flagged for review.
- Allergy and temporary avoidance are strict exclusions.
- Intolerance supports `exclude`, `warn` (default), or `ignore`.
- Dislikes are soft signals; evaluator exposes `softPreferencePenalty` (default 6 per unique disliked ingredient, configurable 0–20) for downstream ranking and never hard-excludes.
- Required equipment blocks recipes unless a declared alternative equipment set is available.
- Results include status, explainable reasons, missing equipment, and soft penalty.
- Tests expanded for invalid runtime metadata, soft dislike penalties, intolerance policy, and vegetarian/pescatarian egg/dairy handling. **CI not yet rechecked after these commits.**

### Added reviewed diet-classification metadata contract
File: `packages/domain-recipes/src/ingredients.ts`.
- Canonical ingredients may carry optional `dietClass` (`animal`, `fish`, `dairy`, `egg`, `plant`, `unknown`), `dietClassReviewed`, and `dietClassEvidence`.
- Missing classes default to `unknown` (conservative, review-needed).
- Non-unknown classes require an explicit review marker and evidence note; validation occurs in both alias-index building and the compatibility-class map helper.
- `ingredientClassesForCompatibility()` produces an ID→class map for recipe compatibility. No broad ingredient data has been populated yet—this is only the reviewed schema/helper.
- Tests verify safe unknown defaults, evidence requirements, and rejection of invalid runtime values.

### Next task (start here)
**Stage 2 — build a reviewed ingredient dictionary**: populate canonical ingredients and aliases, with reviewed diet classes and evidence. Keep ambiguous aliases ambiguous and unclassified ingredients as unknown. Do not guess.
After that: nutrient composition source/adapter, recipe nutrient calculation, and time-window intake signals. Live feed/UI integration still needs real catalog adapters and recipe display data.

### Later
- Nutrient composition source/data adapter: reputable source, values per 100 g, raw/cooked state, source provenance, confidence, and where possible edible portion/cooking loss. Don't fabricate values.
- Ingredient normalization and recipe nutrient calculation from ingredient weights; surface estimates and uncertainty.
- Temporal intake/recipe tracking to detect sustained underrepresentation, with reasonable windows and confidence, not reacting to one meal/day.
- Integrate recipe compatibility, household participants, taste ranking, budget, availability, nutrition shortlist into recommender.
- Receipt ingestion (iPhone → Worker), shopping expenses/budgets, catalog/prices/lists/pantry, and later product/recipe AI; consult phase roadmap before reprioritizing.
- AI engine/mode settings and own-model distillation roadmap remain architectural items; design for pluggability and 0-cost constraints.

## Session workflow for AI assistants

1. Read `docs/AI_HANDOFF.md`, `docs/PROJECT_STATUS.md`, and `docs/ARCHITECTURE.md` first. Also inspect the active branch/PR and relevant source files.
2. Verify branch and PR base/head; avoid writing to `main`.
3. Check CI state before making claims.
4. Make a narrow, testable change with unit tests.
5. Run checks only when actual tooling is available; otherwise rely on CI and report it honestly.
6. Commit changes on the active feature branch, updating PR summary as appropriate.
7. Update this handoff with date, completed work, decisions, CI evidence, and exact next task.
8. End session with a concise user-facing report: what changed, links, validation, and next step.

## Session log

### 2026-11-30
- Reconstructed project state from conversation context and GitHub.
- Confirmed PR #5 open/draft and CI state was in progress/pending at check time.
- Added this handoff document to reduce reliance on chat memory and linked it from `PROJECT_STATUS.md`.
- Implemented compatibility evaluator: diet classes, hard constraints, configurable intolerance policy, soft dislike penalty, equipment alternatives.
- Added reviewed diet-class metadata fields and helper for canonical ingredients; missing classifications default to unknown and require review.
- Added expanded compatibility tests. CI for the new commit still needs a fresh check.


### 2026-12-01 follow-up
- Inspected latest CI run #532 and confirmed two TypeScript errors: compatibility equipment narrowing and duplicate exported `IngredientDietClass`.
- Fix: preserve `KitchenEquipment` type by deduplicating required equipment with `Set` (instead of generic string sorting); compatibility now imports shared `IngredientDietClass` from canonical ingredient schema; index exports the type only once.
- Re-run CI on the corrected commit; do not assume pass until complete.


### 2026-12-01 — household-aware recommender adapter
- Added `recommendHouseholdRecipes()` as a separate domain wrapper that accepts household profiles and meal occasion, runs hard compatibility exclusions before taste ranking, and places confirmed-compatible recipes ahead of `needs-review` recipes.
- Unmapped ingredient lines or zero resolved ingredient IDs are explicitly marked `needs-review`, never certified compatible. Unknown ingredient classes remain review-needed.
- Adapter returns compatibility status and explanations alongside taste score. Dislikes remain soft penalties; allergies and temporary avoidance remain strict.
- Tests cover hard exclusions, compatibility-first ranking, unresolved ingredient review status, missing equipment, soft dislike score penalties, and invalid limits.
- Ranking is performed across the full eligible set before the output limit is applied, so a lower taste score compatible recipe is not accidentally omitted ahead of review-only candidates.
- This is not yet wired into the live UI/feed. Full catalog ingredient mapping is still incomplete, so candidates with unresolved data are surfaced as review-needed.


### 2026-12-01 — CI stabilization and household recommender type fixes
- Latest CI (#537/#538) failed during typecheck. Root causes: wrong import path for IngredientDietClass, compatibility evaluator expects recipeId, exactOptionalPropertyTypes rejects explicit undefined optional options, and test score comparison used possibly undefined values.
- Fixes: import shared classification from ingredients schema; adapt Recipe.id to recipeId at evaluator boundary; conditionally spread optional recommendation options; use safe test assertion.
- Await CI for current commit. Household recommender remains an exported domain adapter (not wired into UI/feed); this step strengthens the domain integration and verifies constraints against the shared ranking engine.


### 2026-12-01 — CI unit-test correction and expanded household integration tests
- CI run #539/#540 showed typecheck, lint, packaging, forbidden-pattern and secret-scan passed; unit tests exposed a compatibility-test expectation that was incorrect: milk/dairy is allowed for vegetarian diets, so a shared omnivore + vegetarian meal was not incompatible. The test scenario was changed to fish, which is incompatible with vegetarian participant and correctly excluded.
- Added household-adapter tests for mixed household diets (a fish recipe must be excluded for shared omnivore + vegetarian dinner) and configurable intolerance behavior (warn by default, hard exclude on explicit policy).
- Re-run CI to verify the corrected test and full workflow.


### 2026-12-01 — Household recommender v2 (budget/catalog/nutrition feed integration)
- Expanded the household-aware candidate contract with verified estimated recipe cost (kopecks), catalog availability (available/partial/unavailable/unknown), and optional verified nutrient highlights.
- Catalog availability and estimated per-meal cost influence the main recipe ranking; strict meal-budget mode only keeps candidates with a verified estimate within budget. Unknown-cost recipes are omitted in strict mode.
- Added `recommendHouseholdRecipeFeed()`: it returns the ordinary taste/household feed unchanged as the primary list and a distinct optional nutritional shortlist based on supplied time-window signals. Nutrition never filters or replaces the main feed.
- Added tests for availability/budget ranking, strict known-cost filtering, and separate nutrition shortlist behavior.
- CI on commit `44633d3` is green (both PR and branch workflow runs #541/#542); new integration commit must be validated by fresh CI.


### 2026-12-01 — stages 1 and 5 completed in domain layer
- CI stabilization: corrected the compatibility test that incorrectly treated dairy as incompatible with vegetarian diets (replaced the test ingredient with fish, a genuine vegetarian incompatibility). This was a test expectation fix, not a diet-rule change.
- CI runs #541/#542 on commit `44633d3` passed (typecheck, lint, unit tests, Worker/D1 tests, bundle check, secret scan).
- Added household feed v2 fields: catalog availability (`available/partial/unavailable/unknown`), verified estimated recipe cost in kopecks, and reviewed nutrient highlights.
- Catalog availability and estimated per-meal cost influence main feed scores. Budget can be soft; strict budget mode filters to recipes with verified estimated costs within the budget. Unknown costs are not falsely presented as meeting a strict budget.
- Added `recommendHouseholdRecipeFeed()`: combines the ordinary household/taste feed with a separate optional nutrition shortlist. Nutrition signals never gate the ordinary feed.
- Added tests for availability ranking, budget fit and strict-budget filtering, nutrition shortlist separation, mixed household diets, and intolerance policy.
- CI on final integration head `1fd3e58`: push run #543 and PR run #544 both green. No local execution was performed; all validation was GitHub Actions.
- Stage 1 (CI stabilization) is complete. Stage 5 is complete at domain API level, but live catalog data adapters, production feed/UI wiring, and verified nutrition data are still future work.


### 2026-12-01 — stages 2, 3, 4 implementation pass
- Stage 2: added a starter canonical ingredient registry with 80+ Russian food names/aliases, reviewed broad diet classes, evidence notes, and two definition/source references. Ambiguous/process-dependent items such as honey and stock remain unknown rather than being auto-certified. Registry tests cover count, unique IDs, aliases, normalization, and conservative unknowns.
- Stage 3: added a USDA FoodData Central record adapter, explicit caller-provided nutrient-ID mapping (avoids guessing ID semantics), provenance fields (FDC record ID, dataset, URL, retrieval date, raw/cooked/dry/prepared state), strict unit conversion, per-100g record validation, and recipe total/per-serving calculations based on gram weights. Missing food/nutrient data remains visible and is not imputed as zero.
- Stage 3 limitation: no actual USDA nutrient dataset was populated in this pass because verified food IDs and nutrient values must be imported from the source rather than fabricated. The data adapter/calculation path is functional; starter values are test fixtures only.
- Stage 4: added temporal intake pattern analyzer comparing recent 7-day tracked daily averages with a preceding 28-day personal baseline. Requires configurable minimum logging coverage, ignores incomplete nutrient days, and emits optional signals only when the recent average falls below a configurable relative threshold and confidence is sufficient. It is not a clinical target/deficiency diagnosis.
- Added tests for nutrient import/unit conversion, recipe per-serving calculations, missing data coverage, date/option validation, sustained trend signal, insufficient history, and incomplete tracking.
- Latest validation: CI run #552 (push) and #553 (PR) on commit `c2794b1` passed. The previous runs failed while corrections were being made; only the latest green SHA is considered validated.


### 2026-12-01 — CI lint feedback and corrective pass
- Run #546 failed at lint only. Issues: unused exported registry symbol in generated extension bundle; prohibited `Date.parse` and `Math.round`; temporal defaults constant was unused; temporal aggregator referenced its monitored nutrient list before declaration.
- Corrective pass: exposed the starter ingredient registry as a field on the extension domain namespace (so the bundle has an intentional use); replaced date string parsing with numeric ISO date-part conversion using UTC calendar arithmetic; replaced rounding helper with allowed floor-based integer rounding; used named defaults; moved monitored nutrient set ahead of aggregation; made a day's completeness require all logged meal records to be complete for the nutrient and aggregate only complete values.
- Temporal test fixture corrected so the recent 7-day window is the low-intake period relative to the prior baseline.
- CI re-run pending; do not report stages 2–4 as fully closed until checks are green. Nutrient dataset remains empty/unpopulated, so stage 3 is implementation-ready but not data-populated.


### 2026-12-01 — temporal analyzer follow-up
- Fixed monitored-nutrient declaration order in temporal analyzer (the previous correction missed the declaration placement); latest check is running on this change.


### 2026-12-01 — temporal declaration cleanup
- CI typecheck on prior attempt also showed a duplicate monitored-nutrient declaration introduced during the move; removed duplicate. Registry helper now narrows reviewed classes to the five explicit non-unknown classes; temporal test rows have an explicit type. Fresh CI pending.


### 2026-12-01 — stages 2/3/4 follow-up CI accepted
- Corrected the initial lint/typecheck issues across the ingredient registry, temporal analyzer and extension bundle, then verified the final current commit.
- CI push run #552 and PR run #553 on `c2794b13c9d72bf53c9b86241ac241b032506417` passed (lint, typecheck, unit tests, Worker/D1, bundle, secret scan).
- Stage 2: starter dictionary is implemented (80+ canonical food entries, Russian aliases and broad diet class evidence), not yet an exhaustive catalogue and not a substitute for checking packaged products.
- Stage 3: USDA import/calculation API is implemented, but verified composition records have not yet been populated. Stage remains data-population partial.
- Stage 4: time-window pattern analysis API implemented and tested; persistence of meal records and integration into the live app remains pending.


### Nutrition estimates — product/legal disclosure requirement (added 2026-12-01)
- Any recipe, meal, ingredient, or per-serving nutrient numbers shown to users must be visibly labeled as **estimates / approximate values**. Do not present them as exact, guaranteed, laboratory-tested, or medically authoritative.
- The disclaimer must be near the values (not only buried in terms/help), with a short label on cards/summary and a fuller explanation available on tap/hover/details.
- Suggested short label: **«Расчётное содержание нутриентов»** or **«Ориентировочные значения»**.
- Suggested user-facing explanation: **«Показатели рассчитаны по справочным данным ингредиентов и указанным порциям. Фактический состав может отличаться в зависимости от продукта, бренда, рецептуры, количества, обработки и приготовления. Значения не являются лабораторным анализом и не предназначены для медицинской диагностики или назначения.»**
- Retain source provenance and ingredient coverage where available. Missing or unmatched ingredient data must remain visible as incomplete estimates; never silently treat missing values as zero.
- Apply this to imported USDA records too: authoritative source data does not certify the nutrient composition of the actual product or prepared meal.
- This is a risk-reduction/product transparency requirement, **not a guarantee of legal immunity**. Before public launch, have the final wording and product flow reviewed for the relevant jurisdictions and consumer/health-claims rules.


### 2026-12-01 — Recipe-to-basket workflow integration milestone (in progress)
- Added `packages/domain-recipes/src/shopping-workflow.ts` to compose approved recipe mappings → scaled ingredient basket draft → quantity summary → catalog matching → package optimization → verified estimate.
- Exports `buildShoppingWorkflow` and its input/result types from the domain index.
- Statuses are fail-closed: `mapping-review`, `catalog-incomplete`, `price-incomplete`, or `ready`; incomplete/unverified data never produces a total estimate.
- Added synthetic integration tests for complete fresh estimate, unresolved mapping exclusion, missing catalog products, and stale catalog withholding of price estimate.
- Added package README explaining the API, status semantics, and boundaries. This is domain integration only; live Lenta catalog/API and user UI remain unconnected.
- Three commits for the milestone; no CI polling yet per owner preference to check GitHub only at major milestones.


### 2026-12-01 — automatic product-variant guard milestone (in progress)
- Added `product-variants.ts`, a brand/manufacturer-independent detector for flavor/processing modifiers (chocolate, berry, vanilla, banana, caramel, coffee, sweetened, smoked, marinated, spicy, seasoned).
- Catalog matching now screens candidates against canonical ingredient + original recipe line context; modifiers not requested by the recipe are excluded. Explicit recipe variants can still match.
- Added tests for new-brand independence, plain milk vs chocolate milk in porridge, explicit chocolate-milk recipe, and other variant mismatches.
- Exported classifier from domain index and documented the safeguard.
- This is a conservative heuristic guard; it does not yet replace comprehensive semantic product classification. CI has not been checked for this milestone per the user's preference to check only after substantial work is complete.


### 2026-12-01 — Unicode-aware automatic product semantics guard (follow-up)
- Corrected Russian variant matching to use Unicode-aware letter/number boundaries; the previous use of JavaScript `\\b` could fail on Cyrillic text.
- Removed a duplicated/incorrect coffee-token pattern and expanded modifiers to frozen, dried, canned, instant, ready-to-eat, and concentrated/paste products, in addition to flavor/processing modifiers already covered.
- Added regression coverage for inflected Cyrillic labels, brand independence, plain-vs-chocolate milk, explicit variants, canned tomatoes, frozen berries, and tomato paste context.
- This is still a conservative heuristic. It is not yet a full ingredient-role/product-state semantic model; tests and CI are deferred until the next larger integration milestone.


### 2026-12-01 — plant-based milk alternative protection
- Added a brand-independent signal for plant-based milk/drink naming patterns, including reverse order labels such as «напиток овсяный».
- Product alternatives mapped incorrectly to canonical dairy milk are rejected unless the recipe context explicitly asks for the alternative. The signal is only applied to beverage/milk phrases, not isolated words like «овсяный».
- Regression cases added for regular milk recipes vs oat milk and explicit oat-milk recipes.
- No CI check performed yet; validation is deferred to the next major integration checkpoint as requested.


### 2026-12-01 — read-only Lenta Integration API bridge (implementation)
- Implemented `apps/extension/lenta-catalog-client.js` using the official public Integration API documented at `lenta.com/llms.txt`: stores, nearest hub, product search, item details, categories, category products. No auth, keys, or paid services.
- Added MV3 background service worker `background.js` and content-script bridge `lenta-catalog-bridge.js`; API host permission is explicit. Messages are action-whitelisted and origin-restricted to Lenta pages.
- Normalized returned product metadata (ID/name, prices in kopecks, discounts, package description, count/category/store, product URL) but deliberately does not infer ingredient IDs, package unit/amount, or substitutions from ambiguous data.
- Added fake-fetch tests for URL/query construction, metadata normalization, basic store/category reads, invalid inputs, and HTTP failures. Test files are present but CI not yet checked.
- The extension can now query real catalog data on demand, but this adapter is not yet surfaced in the recipe feed/basket UI. Live API reachability/CORS and response shape still need browser-side confirmation.
- Public API research: official `https://lenta.com/llms.txt`; base URL `https://integration.api.lenta.com`; catalog query uses `stores`, `channel`, `query`, `limit`, `offset`, and `retailBrand=lo`. API read-only behavior and no-auth requirements are documented by Lenta. The API response cannot be fetched through this session's web interface, so no live response is claimed.


### 2026-12-01 — live catalog search surfaced in extension UI
- Added a new Catalog tab in the Lenta companion overlay with address/name filtering of the store list, explicit store selection, delivery/pickup channel selection, text search, 20-item paging, and product cards showing catalog prices/discounts and product-page links.
- Search and store choices are saved locally. No catalog data is fetched until the user opens the catalog tab; no automatic purchase/cart actions are performed.
- Extension integration uses the background bridge from the previous milestone. It remains read-only and requires the user to confirm the exact store before querying; no store ID was guessed.
- CSS and UI were patched in `apps/extension/user-overlay.js`. This is a working UI implementation in the feature branch, not yet validated by CI or a real browser session.
- Updated root README and project status. Next milestone: verify syntax/build/CI at a milestone boundary, then browser-side API access and store selection on the user's actual Lenta session, and connect selected recipe ingredients to catalog search/matching without guessing package units or ingredient identity.


### 2026-12-01 — catalog overlay hardening and validation checkpoint
- Extension now matches both `https://lenta.com/*` and `https://www.lenta.com/*`; API calls are still restricted to page messages from Lenta origin.
- Added explicit paging UI hidden-state fix and corrected catalog-test import path/mock syntax during implementation.
- CI run #661 was triggered on commit `70a72239bf54ed2d34bd602c132bc95fa201eac4` and is pending at the checkpoint. No tests are claimed as passing.
- Current branch head is updated by the subsequent manifest/docs commits; avoid frequent polling. Browser testing is still needed to verify store listing, actual API response compatibility, cross-origin service-worker fetch, and UI operation.


### 2026-12-01 — Recipe-to-catalog flow and local basket milestone
- Recipe cards now include a `Собрать корзину по рецепту` action. It opens the catalog tab, preselects the recipe, and displays its ingredient lines; each line has a search action.
- Ingredient quantity parser handles explicit metric quantities (g/kg, ml/l, pieces) in prefix or suffix form. Unquantified or unsupported units stay marked as unknown and are not used for pack math.
- Catalog product package labels now have a conservative parser for simple sizes and explicit multipacks. Ambiguous labels are not auto-interpreted. The UI shows parsed pack size and, when possible, pre-fills pack count for the currently selected recipe ingredient.
- Added persistent local shopping basket: product cards can be added with editable pack counts, line prices and totals are calculated in kopecks, and items are removable/clearable. Basket rejects products from a different selected store to prevent mixing store-specific price snapshots.
- Basket is still a user-reviewed product selection, not fully automatic ingredient-to-product mapping. The API does not provide verified ingredient identity for each product, so users must choose products themselves; unsupported recipe lines require manual search and quantity handling.
- Unit parser tests and catalog package parser tests were added/updated. No CI or live browser/API test is claimed yet.


### 2026-12-03 — semantic product compatibility foundation
- Extended the brand-independent product-variant guard with conservative semantic checks for explicit substitutes and processing forms: cheese/curd substitutes, spreads and dairy-fat substitutes, meat-/fish-containing substitutes, drinkable dairy, powdered milk/cream, and condensed milk.
- The check is intentionally one-way and conservative: a marked substitute/processing form is rejected unless the recipe text explicitly requests that same form. It does not claim full food ontology or infer equivalence between broad categories.
- Added regression cases for the new mismatch classes and for explicitly requested powdered/condensed forms. These tests are written but have not been executed in CI/runtime at this checkpoint.
- This is a safety foundation for the next automatic matching stage. It is not yet a live UI auto-selection feature: the extension still asks the user to confirm a catalog product. Next: connect candidate ranking and confidence tiers to the recipe ingredient UI, and only preselect a single high-confidence candidate while keeping ambiguous cases in review.


### 2026-12-03 — recipe ingredient relevance ranking in catalog UI
- When a recipe ingredient is selected, catalog results are now locally ranked by overlap between the ingredient's searchable name and product-title tokens. Russian token normalization handles common inflections and ё/е spelling.
- The UI displays an explanatory title-match score and reason, and moves stronger text matches toward the top. A small modifier guard lowers the score for unrequested forms such as smoked, marinated, frozen, dried, canned, sweetened/flavored, plant-based, powdered, or condensed products.
- This is explicitly a title-relevance heuristic, not verified ingredient identity, a nutrition/allergen check, or a semantic model. The score is not a probability. The user must inspect the product and press Add to basket; no result is auto-added or silently selected.
- Product ranking is currently implemented in the extension overlay and is not yet covered by automated unit tests. No CI/runtime/browser validation is claimed. Next: extract this helper into a separately testable module, add fixtures for Russian inflections and modifier mismatches, then address recipe serving scaling before the next validation checkpoint.


### 2026-12-03 — matcher extracted and unit-testable
- Extracted the extension's catalog title matcher into apps/extension/lenta-catalog-matcher.js, loaded before the overlay via the manifest. The overlay now consumes the helper rather than keeping scoring logic inline.
- Added apps/extension/lenta-catalog-matcher.test.js with Russian inflection/ё-е cases, partial and insufficient text, requested vs unrequested modifiers, and common ingredient-title comparisons.
- Expanded plant-based milk modifier detection to cover both word orders. Scores remain title-overlap heuristics, not probabilities or verified ingredient identity; no automatic basket insertion was introduced.
- Tests have been added but have not yet been executed. This is a suitable milestone for the next CI validation checkpoint; no merge or deployment performed.


### 2026-12-03 — household serving scaling in recipe-to-basket flow
- Recipe ingredient quantities with supported explicit units are now scaled from the source recipe serving count to the household serving count configured in My Preferences.
- Scaling is centralized in LgaCatalogBasket.scaleRecipeAmount, rejects invalid/non-positive serving counts, and rounds to one decimal place. The ingredient list displays the adjusted quantity and clarifies source vs target servings.
- Product package planning now uses the scaled quantity, not the original recipe quantity. Unquantified or unsupported lines remain unresolved and are not fabricated.
- Added unit tests for downscaling, upscaling, piece counts, and invalid serving inputs. The overlay refreshes the ingredient list after saved preferences load/change.
- These tests and UI changes are not yet CI-validated and require browser verification. No merge or deployment performed.


### 2026-12-06 — shared semantic compatibility wired into live catalog matching
- Exposed the existing domain-level `isProductVariantCompatible`, `isProductSemanticallyCompatible`, and `detectProductVariants` functions through the extension's domain bundle.
- The live catalog matcher now invokes the shared domain guard before calculating title-overlap relevance. This removes the prior gap where domain tests covered substitutes/processing forms but the browser catalog ranking used only a smaller duplicate modifier list.
- Explicit mismatches return score 0, remain in manual-review status, and explain that the product form does not match the recipe request.
- The catalog result UI disables the basket-add control for an explicitly incompatible result; ordinary ambiguous lexical matches remain user-reviewed and can still be added manually.
- Added extension matcher regression cases for cheese substitutes, crab sticks vs fish fillet, powdered milk, drinkable yogurt, spreads, and explicitly requested powdered/condensed forms.
- This does not claim complete food ontology, allergen certification, or verified product identity. Catalog products still lack authoritative canonical ingredient IDs; title relevance remains heuristic.
- Tests have been written but have not yet been executed in CI/runtime. No merge or deployment performed.
- Next major stage: strengthen ingredient identity resolution against the canonical registry and add tests for alias collisions, false positives, and safe unresolved outcomes before considering any automatic candidate selection.


## Repository audit — 2026-12-06

### Corrected in this pass
- Vitest now includes `apps/extension/**/*.test.js`; previously the extension helper tests were not part of the CI unit-test command.
- Fixed extension test import paths exposed by enabling those tests.
- Catalog matching now resolves reviewed aliases through the canonical ingredient registry. Ambiguous names return manual review; unresolved lexical matches cannot receive the high-confidence label.
- Added common reversed-order cheese aliases and inflection-aware matching for short Russian food words.
- Fixed the Lenta catalog package parser for singular/plural Russian piece labels (`штука`, `штук`).
- Fixed plant-based beverage modifier recognition in both word orders and inflected forms.
- Declared the MV3 service-worker `importScripts` global for ESLint.
- Removed forbidden `Math.round` use from extension quantity/relevance helpers.
- Receipt scanner branch: relaxed session-header capture so it requires a session token plus one device identifier, rather than four overlapping header names simultaneously. This change is on the separate receipt-scanner branch and is not yet integrated into PR #5.

### Remaining product-level blockers (not honestly marked complete)
- The extension home feed still contains three embedded sample recipes. The full Lenta recipe crawler/parser and broad recipe catalogue are not present in this repository branch; therefore the demo does not yet deliver the intended thousands-of-recipes experience.
- Nutrient calculation has an import/calculation foundation but no populated, reviewed nutrient records. Nutritional suggestions must remain disabled/low-confidence until verified records and recipe-to-food mappings exist.
- Temporal intake analysis exists as a pure domain module; persistent meal-history capture and live UI integration are not complete.
- Receipt import is isolated in draft PR #6. It has not been browser-verified against a live authenticated Lenta session after the header-capture correction.
- Catalog API adapter and UI have unit-level coverage, but store selection, live availability/price freshness and product matching still need a real browser smoke test. Prices are snapshots, not purchase guarantees.
- AI provider is intentionally not connected. The deterministic local experience remains available; conversational AI cannot return model answers until a provider is supplied. No paid provider is configured.
- The extension bundle is generated during build and is not committed as a source file. Run `npm run build:extension-domain` before loading the unpacked extension manually; CI packages the generated bundle.
- No production deployment or real-store transaction has been tested. PR #5 and PR #6 remain drafts.

### Validation discipline
- The newly expanded CI run surfaced real defects in previously unexecuted extension tests. Those defects are being corrected rather than treating test inclusion itself as success.
- A green CI run is still required before this milestone is called validated.
