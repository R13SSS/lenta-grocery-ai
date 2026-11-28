# Meal intent interpreter (model-free first)

The application should understand ordinary-language meal-planning requests without making an AI model responsible for financial or safety-critical values. This module extracts high-confidence numeric constraints and broad intent hints from Russian text.

## Extracted fields
- Budget → integer kopecks
- Days, servings, maximum cooking time → bounded integer counts
- Clear ingredient exclusions → normalized category labels
- Broad hints → quick, economical, variety, lighter, high-protein, spicy, and min-waste
- Raw text is retained for later refinement; no unknown phrase is silently converted into a constraint.

## Scope / limitations
This is a deterministic first-pass parser, not a full Russian NLP system. Ambiguous phrases and allergies require explicit user confirmation before they become hard constraints. It does not choose recipes, calculate prices, or call any AI API. Tests cover the current supported patterns; expansion should be driven by observed user phrases.
