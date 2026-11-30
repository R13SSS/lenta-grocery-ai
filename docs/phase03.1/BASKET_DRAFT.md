# Meal-plan basket draft

This is an intentionally conservative basket preview:
- Selected recipe IDs are deduplicated.
- Missing recipe references are reported rather than silently ignored.
- Raw source ingredient lines are preserved per recipe.
- No quantity/unit conversion or duplicate-ingredient merging is attempted yet.
- Canonical grouping is blocked until line-level reviewed mapping is carried through the recipe data shape. The current recipe-level ingredient ID array is not sufficient to map every line correctly.

This limitation is deliberate: a false merged shopping quantity is worse than a basket preview that clearly shows unresolved lines.
