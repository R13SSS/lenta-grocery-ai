# Phase 03.1 — Recipe preference engine + conservative normalization

**Branch:** `phase-03/recipe-core`  
**Base:** `phase-03/foundation` (foundation and main are unchanged)  
**Status:** implementation commits only; not deployed, merged, or fully CI-verified.

## Product boundaries

Personalized recipe discovery, planning, and recipe-linked spending information are the product core. Receipt ingestion, Scriptable, cloud Worker, catalog, and AI adapters remain replaceable. Recommendation logic stays offline-capable and has no provider dependencies.

## Implemented

- `@lga/domain-recipes`: pure TypeScript domain package with recipe feedback scoring/ranking, conservative normalization, and ingredient alias lookup.
- Feedback weights: like (+2), dislike (−3), save (+2), cooked (+3), skip (−1); tags deduplicated per feedback item.
- Explainable ranking: baseline 50; preferred tag +6; avoided tag −12; learned tag capped ±8; preferred cuisine +10; learned cuisine capped ±6; within prep ceiling +5; slower prep gets a bounded penalty.
- Hard ingredient exclusions, clamped 0–100 scores, deterministic tie sorting, human-readable recommendation reasons.
- `normalizeRecipe` cleans text/tags, preserves ingredient lines and steps, validates basic prep/serving fields and HTTP(S) image/source URLs.
- **No guessed ingredient identities:** `sourceLineKey` is only a normalized key for the original line (quantity included). `ingredientIds` remains empty until a reviewed ingredient alias mapping is available. The engine does not merge duplicate lines or parse quantities/units, nutrition, prices, or absent facts.
- Versioned normalization schema (`RECIPE_SCHEMA_VERSION = 1`) for future migration compatibility.
- Canonical ingredient lookup is separate: only a reviewed alias dictionary resolves a supplied ingredient-name fragment. Collisions return `ambiguous`, unknown names return `unresolved`; the lookup deliberately does not parse recipe lines or quantities.\n- Reviewed source-line mapping seam: exact source-line keys are mapped only after explicit approval, evidence, and dictionary-ID validation. Suggested/ambiguous/unresolved rows do not populate exclusion IDs; duplicate mapping rows are surfaced as ambiguous. See `INGREDIENT_MAPPING.md`.
- Tests cover ranking, normalization, alias lookup and ambiguity handling. They are committed but have not yet been executed in a local checkout; CI status is not claimed.

## Corpus status

A Library export of Lenta recipes is reported as: 20 list pages scanned, 385 links discovered, 336 exported, 49 failed/incomplete, dated 2026-11-28. The raw file could not be materialized into the working container, so it has not been imported. Data quality, source attribution and incomplete records remain to be audited before ingestion.

## Explicit non-goals

This layer does not generate recipes, decide budgets, assign prices, calculate basket totals, or persist user reactions. Cost estimates must keep provenance: actual receipt, current observed store/catalog price, or estimate. Unknown or stale prices stay explicitly unknown/stale; they must never alter recipe relevance.

## Next slices

1. Obtain the raw export and audit source quality/attribution, then produce a safe data fixture with no fabricated fields.
2. Build reviewed ingredient records and aliases from real corpus lines; map ambiguous names to unresolved (not guessing).
3. Recipe → meal plan → basket: consolidate mapped ingredients, pantry deductions, package rounding and substitutions with user confirmation.
4. Recipe-card/detail UI wired to recommendation explanations and accessible like/dislike/save controls; swipe is supplementary.
5. Price-hint seam: price observations carry store, currency, observed-at, unit/package basis and source; stale/missing prices remain unknown.

## Commercial alignment

Spending insight is helpful recipe/basket context, not a “don't shop” mechanism. Evaluate value via useful meal planning, repeat engagement, basket conversion, retention, share of wallet and margin—not simply maximizing checkout amount.
