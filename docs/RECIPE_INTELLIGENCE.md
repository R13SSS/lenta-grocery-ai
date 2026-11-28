# Recipe intelligence — curated recipes and deterministic personalization

**Status:** architecture proposal; initial taste-aware deterministic picker implemented in `apps/worker/src/dishes.ts` (likes influence selection, promos receive a bounded boost, recent/disliked titles are excluded). Full static recipe library and AI-free recipe details remain future work.  
**Constraint:** no mandatory AI, no pay-per-token dependency, no paid fallback, accessible in Russia without VPN.

## Product premise

Recipes are a curated, versioned library. The recommendation engine ranks existing recipes for the user; it does not invent a recipe, quantities, ingredient substitutions, or price estimates at feed time. AI is optional and may only assist with preference extraction or a concise explanation of why a dish matches.

## Recipe record (proposed canonical shape)

- `recipeId`: stable string id
- `title`, `summary`
- `category`, `cuisine`, `tags[]`, `mealTypes[]`
- `ingredients[]`: canonical ingredient key, display name, quantity, unit, optional product/category mapping, optional substitution group
- `steps[]`: verified instruction text
- `prepMinutes`, `cookMinutes`, `difficulty`, `servings`
- `image`: locally hosted/static image path and source/license/credit metadata
- `version`, `updatedAt`, `contentSource`

Ingredient keys should be stable and normalized, not arbitrary title strings. Exact product mapping should be separate from recipe content so catalog changes do not force recipe rewrites.

## User preference profile (proposed)

- Explicit exclusions/allergens (hard constraints; do not infer them from swipe behavior).
- Disliked ingredients (hard or strong penalty depending on user selection).
- Ingredient affinity score (derived from likes, saves, completed/purchased signals).
- Recipe tags/cuisine affinity.
- Ratings and likes.
- Recipe history with recency.
- Shopping history signals: frequency/recency, purchase co-occurrence, category affinity.
- Promotion compatibility: current promo product matched to recipe ingredients/canonical ingredient keys.
- Optional serving size and time preferences.

No raw receipt payloads or personal identifiers go to an AI provider.

## Ranking rules (draft)

First apply hard constraints:
1. Exclude recipes containing explicit allergens or hard-excluded ingredients.
2. Exclude disliked recipes if user marked “never show”.
3. Exclude recipes currently in the plan if duplicate plan cards are not desired.

Then compute an explainable score, all local and deterministic:

`score = 0.30 taste + 0.25 purchaseAffinity + 0.20 promoMatch + 0.15 rating + 0.10 novelty`

Each component normalized to 0–100 before weighting. These weights are initial hypotheses only and must be tuned against real interaction data, not treated as final.

- `taste`: tags/cuisine/ingredient similarity to positive feedback; explicit likes outweigh implicit signals.
- `purchaseAffinity`: ingredients/categories purchased recently or frequently; normalize to avoid staple ingredients dominating.
- `promoMatch`: relevant current promotion mapped to one or more ingredients; no promo data → neutral score, not a zero that suppresses recipes.
- `rating`: user's rating of this recipe; recipes without a rating get neutral baseline.
- `novelty`: reward variety, reduce repeat exposure based on recency; do not punish popular dishes forever.

Tie-break with stable recipe ID (or seeded shuffle) to prevent cards jumping unpredictably between renders.

## Feedback updates (proposed)

- Like/save: positive preference; stronger than a single swipe.
- Dislike swipe: mild negative preference unless user selects “hide ingredient/recipe” (explicit hard exclusion).
- Rating: strongest recipe-specific feedback.
- Add-to-basket: positive intent, but do not assume completion/purchase.
- Receipt purchase: stronger ingredient affinity signal than a recipe swipe, but avoid assuming the purchase means a favorite (quantity/frequency/recency and context matter).
- “Have at home” / substitution: availability signal only, not preference.

Avoid overfitting from one event; cap each signal and decay implicit behavior with time.

## Promotion matching

Promo data must have a freshness timestamp, source, store/location scope and eligibility details. Match product to ingredient canonical keys/category and tag the recipe with the matched ingredient/product. Never label a promo as available or current without verified fresh data.

If a promotion requires loyalty card, quantity limit, or store-specific conditions, show these details separately. Calculate promo savings from source prices in integer kopecks, never AI.

## Deterministic cost model

- All currency values are integer kopecks.
- Ingredient amounts are typed units (g/ml/pcs) with deterministic conversions only where safe.
- Cost estimates come from known catalog product prices and package sizes.
- If product mapping, price, or package quantity is missing, mark the cost as partial/unknown; do not fabricate.
- Distinguish estimated basket purchase cost (whole package purchase) from consumed-ingredient recipe cost (proportional amount).
- Keep product substitutions explicit and traceable.

## Feed experience

- Feed loads immediately from the curated library.
- AI is never auto-triggered by entering the feed or by background prefetch.
- Swipe/keyboard/button interactions are equally available.
- User may request optional AI help only when it is available and within the strict Free-only configuration.
- Explain match reasons in user-friendly language: “вы часто покупаете …”, “попадает в акцию …”, “вам нравятся …”.
- Avoid technical AI quotas/engine names in consumer UI.

## QA tests required before implementation

1. Explicit excluded ingredient never appears in any candidate.
2. Same recipe is not repeated within a configurable recent window.
3. Likes raise matching recipes but don't eliminate diversity.
4. Dislikes lower score but do not become allergy/exclusion unless explicitly requested.
5. Frequent purchase signals are bounded so one staple (e.g. milk) cannot dominate.
6. Promo unavailable/stale data does not crash or incorrectly boost.
7. No promo data yields a usable feed.
8. Recipe cost is stable and reproducible; same input → same output.
9. Missing prices never become invented amounts.
10. Ranking is stable across page reloads when user signals/data haven't changed.

## Implementation stages

1. Create a versioned curated recipe dataset with a small reviewed seed set and licensing/source metadata.
2. Create canonical ingredient taxonomy and mapping rules.
3. Implement ranking as pure functions with unit tests.
4. Build a local preference store and versioned migration.
5. Replace the AI-generated feed route with a local dataset feed and preference-aware ordering.
6. Replace request-time recipe generation and image generation with static licensed images.
7. Add optional AI adapter behind a feature flag; disabled by default and with hard no-paid constraints.
