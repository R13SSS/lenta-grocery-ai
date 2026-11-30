# Basket quantity summary

Basket lines are grouped by approved canonical ingredient IDs. Quantities are summed only when every source line parses as a scalar and the unit token is identical across lines (including all lines being unitless counts). Mixed units, package measures, ranges, and qualitative amounts are retained as source lines and not converted or guessed.

This is a convenience summary, not a purchase-size estimator. It does not convert cups to grams, infer package weights, or select catalog SKUs.
