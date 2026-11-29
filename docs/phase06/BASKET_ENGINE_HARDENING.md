# Basket engine hardening — Phase 06

Date: 2026-11-29  
Base: `phase-04/fix-ingredient-normalizer-ci`  
Work branch: `phase-06/basket-engine-hardening`

## Scope

The current Phase 04 feature branch already contains a deterministic recipe/product matcher and a shopping-plan calculation. Do not duplicate it with a second engine. This branch hardens several edge cases while keeping the main branch and deployed Worker untouched.

## Existing deterministic behavior reviewed

- Product matching is name/token based; explicit synonyms are used where available.
- The weekly plan groups by product ID, combines compatible ingredient amounts, then rounds package quantities once.
- Weighed goods are represented in milli-kilograms and recipe amounts are normalized from grams/kilograms.
- Packaged mass/volume/count are separate. No volume-to-mass conversion is performed.
- Unresolved quantity or incompatible units are kept as unknown rather than priced as zero.
- Prices are sourced from the Lenta Integration API/store observation; recipe text model does not provide prices.

## Changes in this hardening branch

1. **Pet-food false-positive guard.** One-word ingredient queries could match pet food by a shared token (e.g. `курица` against `Корм для кошек с курицей`). Matching now rejects catalog names containing known pet/animal-food context tokens before scoring.
2. **Chicken query aliases.** Common chicken forms (e.g. `курица`, `курицы`, `курицу`) now expand to explicit fillet/breast variants, so `Филе куриное` can match without relying on an inflection that the stemmer misses.
3. **Standalone egg counts.** The source-draft normalizer now parses explicit `1 яйцо`, `2 яйца`, `3 яиц`, and `2 яйца куриные` as count quantities, preserving the canonical ingredient as `яйцо`; fractional egg counts are covered too.
4. **Ambiguous package labels.** `parsePackage` no longer treats the first quantity in multipack notation (such as `2 × 500г`) as the entire package size, and rejects labels with multiple quantity/unit pairs. If a valid API total gross weight is available, the existing conservative fallback may use it; otherwise mass purchase quantity remains unresolved.

## Regression coverage added

- One-word chicken query cannot select pet food; common chicken cuts still match.
- Multipack and multi-quantity labels are rejected as ambiguous.
- Standalone egg amounts (including common plural forms and fractions) are parsed as pieces.
- A multipack may be calculated only from the API total gross weight; without it the amount stays unknown.
- Existing package parsing, unit separation, and weekly-plan aggregation tests remain in place.

## Remaining limitations / next priorities

- Ingredient-to-product matching is still heuristic. The new pet-food guard is a targeted safety filter, not a general classifier or a confidence score.
- Matching does not yet expose a review queue for ambiguous product candidates.
- Pantry inventory subtraction and leftover tracking are not integrated into the weekly plan.
- A product's attributes (fat %, cut, brand, dietary properties) may still require stronger candidate ranking and user confirmation.
- Price estimate coverage must remain visible; partial totals must never be presented as complete basket totals.

## Validation

The changes are committed to an isolated branch only. CI must be checked on the branch after these commits; no merge or deployment is performed by this work.

## Follow-up hardening added in the latest commit

- Product matches must preserve explicitly specified percentages and dietary/form qualifiers. The query can be broad, but the ingredient name is passed as an attribute constraint to candidate scoring.
- The alternatives endpoint uses the same constraint guard so it does not display incompatible variants as viable alternatives.
- Multipack wording such as count + «по» + package size is rejected by the parser; an API total gross weight may still be used by the existing explicit fallback.
- No database schema, deployment, or main-branch change is made by this hardening.

## Ingredient-key whitespace regression

The Phase 06 ingredient-key normalizer had an over-escaped whitespace regex (`\\s`), so repeated spaces/tabs were not collapsed before alias lookup. It is now corrected to match whitespace; tests cover both repeated spaces and tab/newline input. This affects merge keys only and does not add stemming or new semantic aliases.

## Negative-match retry cooldown

Catalog no-match rows are no longer treated as permanent. A null product match is retried after 24 hours, while a recent negative result is kept in cooldown to avoid repeated catalog calls on every recipe view. Positive product matches remain store-scoped and are not re-searched by this rule.

## Stale-price refresh and transparency

Recipe detail and weekly plan now attempt to refresh up to 8 stale SKU observations per request (6-hour age threshold), separately from the 12-item resolution cap. If Lenta is unavailable, the last known price remains in the estimate, but it is flagged as stale; stale promo savings are not counted. Basket/recipe/plan responses expose stale-price counts and the UI warns users. This preserves the established last-known-price fallback while avoiding a silent claim of freshness.
