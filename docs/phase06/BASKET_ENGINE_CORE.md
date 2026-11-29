# Phase 06 preparation — deterministic basket engine

## Scope

The package \`@lga/basket-engine\` is a pure domain component. It does not fetch Lenta data, persist pantry state, select a store, perform fuzzy ingredient matching, or use an AI model.

## Invariants

1. **Exact units only.** Canonical base quantities are milli-grams, milli-milliliters, and milli-pieces (1 base unit = 1,000 internal ticks). Conversions use integer ratios and reject any result that cannot be represented exactly at this precision.
2. **No mass/volume equivalence.** g/kg/mg are mass; ml/l are volume; pieces are count. A mass ingredient cannot be covered by a volume product or pantry entry.
3. **No silent ingredient merge.** The default key is normalized text. Semantic aliases require a reviewed \`canonicalKey\`.
4. **Pantry first.** Required amount is aggregated before pantry subtraction. Only the exact key + dimension inventory is used.
5. **Evidence before SKU.** Product candidates must carry a source reference and a valid observation timestamp. A null price stays unknown; zero kopecks is valid.
6. **Store-specific prices.** Store-scoped product observations are ignored unless the same store ID is supplied. The project’s primary store is store ID \`46\`, but the engine does not hard-code it.
7. **Cost is package spend.** For each SKU, package count is \`ceil(deficit / package size)\`. The engine chooses the single SKU with lowest actual package spend; ties are broken by less overbuy, then lower unit price, fewer packages, then stable ID.
8. **Partial totals are not full totals.** \`knownSubtotalKopecks\` is a partial known sum. \`estimatedTotalKopecks\` is null unless every recipe ingredient and every required purchase is resolved.
9. **Price freshness is outside this core.** The observation date/source is exposed, but the caller must check staleness and store context before labelling the estimate current.
10. **Bounds fail closed.** Excessive quantities, package counts, invalid prices, and overflow do not produce rounded or guessed values.

## Status values

- \`pantry-covered\`: no purchase is needed for this line.
- \`ready\`: a priced, evidence-backed product/package plan is selected.
- \`price-unknown\`: matching product records exist, but none has a usable price.
- \`no-product\`: no evidence-backed match is available for this key and dimension.
- \`package-limit\`: priced records exist, but none can cover the deficit within the package-count/bounds rules.
- \`unresolved\`: quantity/name/unit cannot be safely normalized; item is in the separate unresolved list.

## Limitations in this first package

- A single SKU per ingredient; mixed package combinations are not optimized.
- No alternatives/substitutions.
- Exact canonical-key match only; no Russian declension, synonyms, brand/attribute semantics, or fuzzy search.
- No current-price TTL calculation yet.
- Household measures are unresolved until a verified conversion is available.
- No recipe serving-scaling step yet; callers must pass quantities for the selected serving count.
- The package is not yet wired into the Worker, app UI, or persistent pantry/list tables.

## Next development gate

Implement the ingredient↔catalog matching layer and its review workflow, then connect it to the real catalog adapter only after Phase 04 receipt ingestion and the store-46 catalog evidence are available. Never auto-confirm a fuzzy candidate.
