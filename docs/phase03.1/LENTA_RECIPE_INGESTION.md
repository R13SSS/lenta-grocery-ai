# Lenta recipe ingestion boundary

## Scope

This package boundary accepts records emitted by an upstream Lenta recipe parser. It is not an HTML parser, crawler, browser scraper, or claim that a complete Lenta corpus has been imported. The existing parser can be connected without coupling domain logic to network or browser APIs.

## Contract

- Source identity is the Lenta recipe ID plus canonical HTTPS URL under `lenta.com/recipes/`.
- Query strings and fragments are removed from canonical URLs; off-domain, insecure, and non-recipe URLs are rejected.
- Retrieval time is required and must be an offset-aware ISO timestamp. Future timestamps beyond the configured clock skew are rejected.
- Records are normalized through the existing `normalizeRecipe` implementation. Ingredient text and steps are preserved; canonical ingredient IDs remain empty until reviewed mappings are applied.
- Duplicate ID/URL pairs are counted and skipped. Conflicting IDs or URLs are rejected rather than silently merged.
- Freshness and completeness are explicit. Missing ingredients or instructions are marked incomplete; old observations are marked stale. Neither state is converted into fabricated content.
- Rejected records retain a reason and source ID for an operator review queue.

## Non-goals and remaining integration

This change does not fetch Lenta pages, bypass access controls, or add paid infrastructure. A separate replaceable ingestion adapter must call the existing parser, provide retrieval timestamps, and persist the accepted batch. The extension feed remains unchanged until a real corpus is imported and quality-reviewed. Live Lenta crawl results, catalog-scale coverage, and browser behavior are not verified by these unit contracts.

## Validation

The Vitest cases cover URL allowlisting, canonicalization, provenance, deduplication conflicts, stale/incomplete handling, timestamp validation, and normalization errors. CI must run on the feature branch before this contract is treated as validated.


## Existing export adapter

The project already has a Library export in schemaVersion 1 (`lenta-recipes-export.json`, 2026-11-28). `lenta-recipe-export.ts` maps its actual field names (`ingredients`, `steps`, `source`, `fetchedAt`) into the domain ingestion contract. It preserves source text, servings only when they are a positive integer, and prep duration only when it is a supported whole-minute ISO-8601 value. It preserves parser confidence and `schema.org/Recipe` data-source labels as provenance, not as evidence of product availability or nutrition correctness. The numeric recipe ID must match the final ID in its source URL.

The full 336-record raw file has not yet been imported: indexed Library reads were available, but raw-byte materialization was denied. Tests use representative values observed in the export and do not claim a full-corpus audit.
