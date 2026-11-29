# Phase 03.1 — Recipe preference engine (foundation)

**Branch:** `phase-03/recipe-core`  
**Base:** `phase-03/foundation` (Phase 03 foundation remains untouched)  
**Status:** implementation increment; not deployed and not merged to `main`.

## Why this slice

The product's actual core is personalized recipe discovery, planning, and recipe-linked spending hints. Receipt scraping, iPhone Scriptable, cloud Worker and catalog adapters are replaceable integration layers; they must not become dependencies of the recipe engine.

## Implemented

- `@lga/domain-recipes`: pure TypeScript domain package, no I/O, storage, network, AI-provider, or Lenta dependency.
- Feedback actions: like (+2), dislike (−3), save (+2), cooked (+3), skip (−1).
- Feedback produces weighted tag and cuisine preference aggregates; tags are deduplicated per event.
- Explainable recipe score starts at 50; explicit preferred tag +6; avoided tag −12; learned tag weight clipped to ±8 per feature; explicit preferred cuisine +10; learned cuisine weight clipped to ±6; a recipe within the preferred prep-time ceiling +5; slower recipes receive a bounded penalty.
- Hard ingredient exclusions remove a recipe rather than merely lowering its score.
- Score clamps to 0–100; ordering is deterministic (score descending, ID ascending).
- Explanation reasons reflect positive matches, explicit avoid-tags, learned preference signals and prep-time tradeoffs.
- Invalid actions and invalid time bounds throw a domain error instead of silently corrupting scores.
- Seven Vitest cases cover preference learning, deduplication, exclusions, ranking/explanations, deterministic ties, and invalid inputs.

## Recipe corpus status

The Library contains `lenta-recipes-export.json` from lenta.com: 20 list pages scanned, 385 recipe links found, 336 exported, 49 failed/incomplete (exported 2026-11-28). The raw file could not be materialized into the working container, so it has **not** been imported or altered in the repository. A quality/normalization audit and attribution check remain before production integration.

## Explicit non-goals

This engine does **not** make budget decisions, assign prices, calculate basket costs, generate recipes, or store personal feedback. No financial or catalog data is fabricated. Cost is a separate downstream calculation with provenance (actual receipt price vs current catalog price vs estimate), so a future pricing outage cannot poison recipe relevance.

## Next slices

1. **Recipe data contract and normalization:** work with the corpus once its raw file is available; normalize ingredient IDs, tags, cuisine, preparation time, servings, and image attribution; audit malformed/incomplete ingredient lines and missing time fields.
2. **Recipe-card/detail UI:** connect recommendation reasons, like/dislike/save, servings, and recipe detail to the deployed app shell; use visible buttons in addition to swipe.
3. **Recipe → meal plan → basket:** consolidate ingredients across recipes, apply pantry stock, package rounding and substitutions.
4. **Cost-hint adapter:** calculate estimated ingredient and per-serving cost only from explicit store-specific catalog observations; mark unknown ingredients and stale price observations.
5. **Replaceable integration seam:** keep catalog, receipt/Scriptable and AI providers behind ports; core recipe ranking stays usable offline with local recipe data.

## Important product/business rule

Spending insights must be framed as helpful recipe/basket information, not as “don't shop” or anti-retail budgeting. The goal is to support appropriate meal choice and conversion while validating value to Lenta through repeat engagement, basket conversion, retention, share of wallet and margin—not simply maximizing the checkout amount.
