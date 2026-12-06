# Lenta recipe export adapter and ingestion

## Existing source format

The project Library contains \`lenta-recipes-export.json\`, a browser export created on 2026-11-28:
- 20 list pages scanned
- 385 recipe links discovered
- 336 recipes exported
- 49 failed or incomplete

The export uses \`schemaVersion: 1\`, \`source: "lenta.com"\`, \`exportedAt\`, and recipe fields \`id\`, \`title\`, \`description\`, \`servings\`, \`ingredients\`, \`steps\`, \`image\`, \`prepTime\`, \`source\`, \`fetchedAt\`, \`confidence\`, and \`dataSource\`.

## Adapter behavior

\`ingestLentaRecipeExport\` adapts that exact schema to the existing domain normalizer:
- \`ingredients\` and \`steps\` are mapped to source ingredient/instruction lines without rewriting their text.
- Numeric servings are accepted only when the entire value is a positive integer.
- ISO-8601 preparation durations are accepted only at whole-minute precision; unsupported or missing values remain unknown.
- The source recipe ID must match the numeric suffix in its canonical Lenta URL.
- Source confidence and \`schema.org/Recipe\` provenance are retained.
- Invalid rows are reported individually; valid rows in the same export are still processed.
- \`null\` ingredient quantities remain literal source text and are not converted into guessed quantities.
- The adapter does not treat the export's \`confidence: "verified"\` label as verification of price, availability, ingredient identity, nutrition, or basket compatibility.

## Import status and limitation

The export was found in the personal Library and its schema/content were inspected through indexed file reads. The file's raw-byte materialization was unavailable in this session, so the complete 336-record corpus has **not** been committed to the repository or imported. The adapter is tested against the observed export shape using representative source fields; a full-corpus audit and real import still require the original JSON bytes.

## Next integration

Once the original export is available as an authorized raw file or is downloaded by the owner and added to the repository/Project, run it through this adapter, review all rejected and incomplete rows, produce a versioned catalog artifact, then connect that reviewed corpus to the recommendation feed. Do not replace the sample feed until the imported corpus has passed the audit.
