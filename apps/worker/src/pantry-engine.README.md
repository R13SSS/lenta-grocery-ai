# Pantry calculation core

Pure Worker-domain helpers for inventory coverage. It canonicalizes names through the existing conservative ingredient map, converts only mass to mass, volume to volume, and pieces to pieces, and allocates stock in selected-recipe order.

- Storage unit: milli-base units (1,000 ticks = 1 g, 1 ml, or 1 piece).
- Supported units: g/kg/mg, ml/l, pcs/шт. Household measures are unresolved.
- The amount to buy is the residual in the base unit after pantry allocation.
- Optional ingredients are skipped.
- No AI, fuzzy matching, density assumptions, or network calls.

This module is not yet wired to the D1 pantry table, plan endpoint, or UI. That integration is a separate step.
