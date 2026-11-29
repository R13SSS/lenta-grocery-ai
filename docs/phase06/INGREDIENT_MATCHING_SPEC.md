# Ingredient ↔ Catalog Matching — implementation specification

## Principle

A recipe ingredient is a semantic concept; a Lenta SKU is a purchasable package. The matcher must separate **candidate discovery** from **purchase confirmation**. Similar wording is not sufficient proof.

## Candidate pipeline (planned, not implemented)

1. **Identifier match (highest confidence):** exact catalog ID/barcode already attached to a reviewed ingredient mapping.
2. **Reviewed canonical key:** exact \`canonicalKey\` and dimension match from a previously confirmed mapping.
3. **Attribute compatibility:** compare explicit recipe/catalog attributes such as product type, fat percentage, cut, preparation, and package form. Missing attributes are unknown, not wildcard-confirmed.
4. **Text candidate search:** normalized tokens, Russian morphology, synonym dictionary and spelling variants may retrieve candidates, but only produce suggestions.
5. **Review queue:** ambiguous/low-confidence matches stay \`needs_review\`; owner confirms or rejects them. Store confirmation with source, timestamp, matcher version, and attributes.

## Proposed record shape

- Ingredient: \`ingredientId\`, display name, reviewed canonical key, dimension, optional attributes, unit-resolution status.
- Product candidate: \`productId\`, catalog title, barcode/identifier, package quantity/unit, store ID, observed price, price observation time/source, explicit attributes.
- Match record: \`ingredientId\`, \`productId\`, \`matchMethod\` (identifier / reviewed-key / attributes / text-suggestion), \`status\` (confirmed / rejected / needs-review), \`confidence\` (qualitative initially), \`matcherVersion\`, \`reviewedAt\`, \`evidenceRef\`.

## Safety rules

- Identifier mismatches are never overridden by text similarity.
- Mass/volume/count dimensions must agree.
- Package size must be parseable and positive.
- Store prices are tied to the exact selected store.
- Promotions and regular prices are separate observations; don't overwrite history.
- Fuzzy candidates must not become an auto-selected SKU until a labelled dataset demonstrates a safe threshold and zero wrong auto-confirmations on the acceptance set.
- User correction must be durable and must override future automatic suggestions.
- If no candidates exist, show “no verified match” and preserve the original ingredient; do not silently substitute.

## Evaluation before automation

Build a small labelled set from actual catalog records and actual recipe lines. Measure exact match precision, false-positive rate, coverage, and the number of manual confirmations. False-positive rate is the priority metric: a wrong ingredient can make a recipe unusable.
