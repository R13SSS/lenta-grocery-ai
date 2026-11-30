# Conservative ingredient scaling

Scaling is intentionally limited to a leading scalar quantity that the parser recognizes. The original source line is retained in the result. Unsupported package measures, ranges, and qualitative amounts remain unchanged; this avoids multiplying words or guessing package sizes. Servings must be finite and positive. Values are rounded to three decimal places for display and formatted with a decimal comma.

The helper does not convert units, estimate packaging weights, normalize culinary quantities, or assert that all recipe ingredients scale linearly (seasoning and cooking-time adjustments remain a human/UX concern).
