# E2 — Deterministic recommendation facade

**Branch:** `phase-03/e2-recommendation-integration`  
**Status:** recommendation facade and extension adapter are implemented. The extension loads the shared domain through a reproducible esbuild bundle; CI packages an installable extension artifact.

## Purpose

Provide one domain-level entry point that turns a reviewed recipe snapshot, the current user preference snapshot, current per-recipe feedback, and validated algorithm configuration into ranked recipe records with explanations.

This is the boundary the web/extension presentation and future Lenta host integration should call. Presentation code must not reimplement ranking rules.

## Contract

`@lga/domain-recipes/recommend` exports `recommendRecipes(recipes, options)`, which accepts:

- `recipes`: normalized recipe-domain records with stable unique IDs;
- `preferences`: explicit preferences and hard ingredient exclusions;
- `feedback`: the current feedback state, at most one record per known recipe ID; one record can carry independent `like`/`dislike`, `save`, and `cooked` signals; legacy single-action records remain supported;
- `config`: validated algorithm parameters;
- `limit`: a non-negative integer result limit.

It returns full recipe records with a score and human-readable reasons. Results are deterministic for identical inputs.

## Safety and correctness rules

1. Explicit ingredient exclusions remain hard constraints; ranking cannot override them.
2. A recipe explicitly marked `dislike` is excluded from the visible candidate list.
3. Negative feedback still contributes negative tag/cuisine learning for other recipes.
4. Duplicate recipe IDs and conflicting current feedback records are rejected instead of silently choosing one.
5. The function is pure: no storage, network, browser APIs, AI provider, or hidden mutable state.
6. The caller owns persistence, profile consent, catalog freshness, and the conversion from stored feedback into the current-state snapshot.
7. Missing recipe facts remain missing. This facade does not infer cooking times, ingredients, nutrition, prices, or product availability.

## AI boundary

The deterministic facade is the source of truth for ordinary recommendation ranking. A future AI adapter may interpret natural-language requests and produce typed preference proposals, but proposals must be validated and applied by domain/application logic. AI output must never bypass hard exclusions, ingredient mapping review, price provenance, or user confirmation for material menu changes.

The same contract works with no AI provider configured. AI unavailability must not prevent recipe browsing, ranking, or planning.

## Current limitations

- The extension still displays a small curated demo fixture; this facade does not claim the full Lenta recipe corpus has been imported.
- Recipe cards have not yet been wired to this facade.
- Persistent user profile and feedback storage are still owned by the host adapter.
- The raw recipe export requires source-quality review and line-level ingredient mapping before it can become a production catalog.
- Cooking-time filtering is only reliable for recipes with verified `prepMinutes`.

## Acceptance tests

The accompanying tests cover explainable results, preference learning, dislike suppression, hard exclusions, limits, deterministic output, duplicate identities, conflicting feedback snapshots, combined feedback signals, and conversion of extension storage preferences.

Before treating E2 as accepted, CI must pass and the presentation adapter must consume this facade rather than maintain a second ranking implementation.
