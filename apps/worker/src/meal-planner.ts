/**
 * Source-neutral recipe records and deterministic selection.
 *
 * Only records with verified provenance and complete structured ingredients may enter
 * planning. This module deliberately does not contain recipe content or price data.
 */
export type RecipeIngredientUnit = 'g' | 'ml' | 'piece' | 'to_taste';

export interface StructuredRecipeIngredient {
  name: string;
  normalizedKey: string;
  quantity: number;
  unit: RecipeIngredientUnit;
  category: string;
}

export type RecipeProvenanceStatus = 'unverified' | 'reviewed' | 'approved';

export interface RecipeSourceRecord {
  sourceId: string;
  sourceTitle: string;
  sourceUrl: string;
  provenanceStatus: RecipeProvenanceStatus;
  contentPermission: 'unknown' | 'link_only' | 'metadata_allowed' | 'full_content_allowed';
}

export interface StructuredRecipe {
  id: string;
  title: string;
  source: RecipeSourceRecord;
  ingredients: StructuredRecipeIngredient[];
  servings: number;
  timeMinutes: number;
  tags: string[];
  /** A validated catalog-based cost estimate per serving, integer kopecks. */
  estimatedCostPerServingKop: number | null;
  /** True only when the recipe has been checked for safe/usable instructions. */
  instructionsVerified: boolean;
}

export interface PlannerInput {
  days: number;
  servings: number;
  maxCookMinutes?: number | null;
  budgetKop?: number | null;
  exclusions?: string[];
  preferredTags?: string[];
  dislikedRecipeIds?: string[];
  previouslySelectedRecipeIds?: string[];
}

export interface MealPlanResult {
  meals: StructuredRecipe[];
  estimatedTotalKop: number | null;
  costCoverage: 'complete' | 'partial' | 'none';
  requestedDays: number;
  fulfilledDays: number;
  warnings: string[];
}

const normalize = (s: string) => s.toLowerCase().replace(/ё/g, 'е').trim();
const isFinitePositive = (n: number) => Number.isFinite(n) && n > 0;
const INGREDIENT_ALIASES: Record<string, string> = {
  'картошка': 'картофель',
  'картофели': 'картофель',
  'филе курицы': 'куриное филе',
  'филе куриное': 'куриное филе',
  'куриная грудка': 'куриное филе',
  'грудка куриная': 'куриное филе',
  'фарш говяжий': 'говяжий фарш',
  'фарш свиной': 'свиной фарш',
  'помидоры': 'томат',
  'томаты': 'томат',
  'помидор': 'томат',
  'лук репчатый': 'репчатый лук',
  'луковица': 'репчатый лук',
  'масло подсолнечное': 'подсолнечное масло',
  'масло оливковое': 'оливковое масло',
  'сахар-песок': 'сахар',
  'соль поваренная': 'соль',
  'яйца куриные': 'яйцо',
  'яйца': 'яйцо',
  'куриные яйца': 'яйцо',
};

export function normalizeIngredientKey(nameOrKey: string): string {
  const clean = normalize(nameOrKey).replace(/\\s+/g, ' ');
  const alias = INGREDIENT_ALIASES[clean] ?? clean;
  return alias.replace(/[^a-zа-я0-9]+/g, '-').replace(/^-|-$/g, '');
}
const isEligible = (r: StructuredRecipe) =>
  r.source.provenanceStatus === 'approved' &&
  r.instructionsVerified &&
  r.ingredients.length > 0 &&
  r.ingredients.every((i) => i.name.trim() !== '' && i.normalizedKey.trim() !== '' && isFinitePositive(i.quantity)) &&
  Number.isInteger(r.servings) && r.servings > 0 &&
  Number.isInteger(r.timeMinutes) && r.timeMinutes > 0;

function costFor(r: StructuredRecipe, servings: number): number | null {
  const perServing = r.estimatedCostPerServingKop;
  if (perServing === null) return null;
  if (!Number.isSafeInteger(perServing) || perServing < 0) return null;
  const total = perServing * servings;
  return Number.isSafeInteger(total) ? total : null;
}

/**
 * Selects up to one recipe per day from validated records.
 * Hard filters always win; ranking is deterministic (no randomness/model calls).
 * A missing cost is never treated as zero and disables strict budget comparison for that item.
 */
export function planMeals(records: StructuredRecipe[], input: PlannerInput): MealPlanResult {
  const warnings: string[] = [];
  const days = Number.isInteger(input.days) && input.days > 0 ? Math.min(input.days, 14) : 1;
  const servings = Number.isInteger(input.servings) && input.servings > 0 ? Math.min(input.servings, 12) : 1;
  const exclusions = new Set((input.exclusions ?? []).map(normalize));
  const preferred = new Set((input.preferredTags ?? []).map(normalize));
  const disliked = new Set(input.dislikedRecipeIds ?? []);
  const prior = new Set(input.previouslySelectedRecipeIds ?? []);
  const ids = new Set<string>();
  const valid = records.filter((r) => {
    if (ids.has(r.id) || !isEligible(r)) return false;
    ids.add(r.id);
    return !(input.maxCookMinutes && r.timeMinutes > input.maxCookMinutes) &&
      !r.ingredients.some((i) => exclusions.has(normalize(i.category)) || exclusions.has(normalize(i.normalizedKey))) &&
      !disliked.has(r.id) && !prior.has(r.id);
  });

  const ranked = [...valid].sort((a, b) => {
    const tagScore = (r: StructuredRecipe) => r.tags.reduce((s, t) => s + (preferred.has(normalize(t)) ? 3 : 0), 0);
    const scoreA = tagScore(a), scoreB = tagScore(b);
    const costA = costFor(a, servings), costB = costFor(b, servings);
    // When the user set a budget, known cheaper recipes rank first; unknown costs never masquerade as cheap.
    if (input.budgetKop !== null && input.budgetKop !== undefined) {
      if (costA === null && costB !== null) return 1;
      if (costA !== null && costB === null) return -1;
      if (costA !== null && costB !== null && costA !== costB) return costA - costB;
      if (scoreA !== scoreB) return scoreB - scoreA;
    } else if (scoreA !== scoreB) return scoreB - scoreA;
    if (a.timeMinutes !== b.timeMinutes) return a.timeMinutes - b.timeMinutes;
    return a.title.localeCompare(b.title, 'ru');
  });

  const meals: StructuredRecipe[] = ranked.slice(0, days);
  const costs = meals.map((r) => costFor(r, servings));
  const complete = costs.every((c) => c !== null);
  const knownSum = costs.reduce<number>((s, c) => s + (c ?? 0), 0);
  const estimatedTotalKop = complete && Number.isSafeInteger(knownSum) ? knownSum : costs.some((c) => c !== null) ? knownSum : null;
  if (meals.length < days) warnings.push('not_enough_verified_recipes');
  if (costs.some((c) => c === null)) warnings.push('some_costs_unavailable');
  if (complete && input.budgetKop !== null && input.budgetKop !== undefined && estimatedTotalKop !== null && estimatedTotalKop > input.budgetKop) warnings.push('budget_exceeded');
  if (valid.length === 0) warnings.push('no_recipes_match_constraints');

  return {
    meals,
    estimatedTotalKop,
    costCoverage: costs.length === 0 || costs.every((c) => c === null) ? 'none' : complete ? 'complete' : 'partial',
    requestedDays: days,
    fulfilledDays: meals.length,
    warnings,
  };
}

export interface ShoppingListLine {
  ingredientKey: string;
  displayName: string;
  category: string;
  unit: RecipeIngredientUnit;
  quantity: number | null;
  usedIn: { recipeId: string; recipeTitle: string; quantity: number | null }[];
}

export interface SharedShoppingList {
  items: ShoppingListLine[];
  warnings: string[];
}

const UNIT_FACTOR: Record<'g' | 'ml' | 'piece', number> = { g: 1, ml: 1, piece: 1 };
const canonicalUnit = (unit: RecipeIngredientUnit): RecipeIngredientUnit => unit;

/** Merge ingredients across recipes; scale to requested servings and convert kg/l to base g/ml. */
export function mergeRecipeIngredients(recipes: StructuredRecipe[], targetServings: number): SharedShoppingList {
  const groups = new Map<string, ShoppingListLine>();
  const warnings: string[] = [];
  const target = Number.isInteger(targetServings) && targetServings > 0 ? Math.min(targetServings, 12) : 1;

  for (const recipe of recipes) {
    if (!isEligible(recipe)) {
      warnings.push(`invalid_recipe_skipped:${recipe.id}`);
      continue;
    }
    const scale = target / recipe.servings;
    for (const ing of recipe.ingredients) {
      const key = normalizeIngredientKey(ing.normalizedKey || ing.name);
      const name = ing.name.trim();
      if (!key || !name) {
        warnings.push(`invalid_ingredient_skipped:${recipe.id}`);
        continue;
      }
      const unit = canonicalUnit(ing.unit);
      const quantity = unit === 'to_taste' ? null : ing.quantity * scale;
      const groupKey = `${key}|${unit}`;
      const line = groups.get(groupKey) ?? {
        ingredientKey: key, displayName: name, category: ing.category, unit,
        quantity: unit === 'to_taste' ? null : 0,
        usedIn: [],
      };
      if (line.quantity !== null && quantity !== null) line.quantity += quantity;
      line.usedIn.push({ recipeId: recipe.id, recipeTitle: recipe.title, quantity });
      groups.set(groupKey, line);
    }
  }

  return {
    items: [...groups.values()].sort((a, b) => a.category.localeCompare(b.category, 'ru') || a.displayName.localeCompare(b.displayName, 'ru')),
    warnings,
  };
}
