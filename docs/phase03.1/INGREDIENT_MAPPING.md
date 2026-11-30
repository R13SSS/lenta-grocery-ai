# Reviewed Ingredient Mapping

The recipe normalizer intentionally keeps ingredient source lines separate from canonical ingredient identities. This module is a controlled bridge:

- **approved** mappings only populate `recipe.ingredientIds` used for exclusion filtering;
- **suggested** rows remain visible but are not accepted as facts;
- **ambiguous** collisions are surfaced, never arbitrarily selected;
- **unresolved** source lines remain intact, preserving quantity and wording;
- approval requires a known dictionary ID and non-empty reviewer evidence;
- mappings match exact normalized source-line keys, not fuzzy text.

This is a workflow contract and test fixture only. It does not claim the Lenta recipe corpus has been reviewed or mapped. No real recipe mappings are included until the source export is available and reviewed.
