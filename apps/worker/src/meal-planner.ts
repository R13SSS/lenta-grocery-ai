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
const isEligible = (r: StructuredRecipe) =>
  r.source.provenanceStatus === 'approved' &&
  r.instructionsVerified &&
  r.ingredients.length > 0 &&
  r.ingredients.every((i) => i.name.trim() !== '' && i.normalizedKey.trim() !== '' && i.quantity >= 0) &&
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
  const valid = records.filter(isEligible).filter((r) =>
    !(input.maxCookMinutes && r.timeMinutes > input.maxCookMinutes) &&
    !r.ingredients.some((i) => exclusions.has(normalize(i.category)) || exclusions.has(normalize(i.normalizedKey))) &&
    !disliked.has(r.id) && !prior.has(r.id)
  );

  const ranked = [...valid].sort((a, b) => {
    const tagScore = (r: StructuredRecipe) => r.tags.reduce((s, t) => s + (preferred.has(normalize(t)) ? 3 : 0), 0);
    const scoreA = tagScore(a), scoreB = tagScore(b);
    if (scoreA !== scoreB) return scoreB - scoreA;
    const costA = costFor(a, servings), costB = costFor(b, servings);
    if (input.budgetKop !== null && input.budgetKop !== undefined && costA !== null && costB !== null && costA !== costB) return costA - costB;
    if (a.timeMinutes !== b.timeMinutes) return a.timeMinutes - b.timeMinutes;
    return a.title.localeCompare(b.title, 'ru');
  });

  const meals: StructuredRecipe[] = [];
  const seenCategories = new Set<string>();
  for (const recipe of ranked) {
    if (meals.length >= days) break;
    const recipeCategories = new Set(recipe.ingredients.map((i) => normalize(i.category)));
    const diversityPenalty = [...recipeCategories].filter((c) => seenCategories.has(c)).length;
    // Favor category diversity only after preferences and affordability.
    if (meals.length > 0 && diversityPenalty > recipeCategories.size / 2 && ranked.length - meals.length > 1) continue;
    meals.push(recipe);
    for (const c of recipeCategories) seenCategories.add(c);
  }

  const costs = meals.map((r) => costFor(r, servings));
  const complete = costs.every((c) => c !== null);
  const knownSum = costs.reduce<number>((s, c) => s + (c ?? 0), 0);
  const estimatedTotalKop = complete && Number.isSafeInteger(knownSum) ? knownSum : costs.some((c) => c !== null) ? knownSum : null;
  if (meals.length < days) warnings.push('not_enough_verified_recipes');
  if (costs.some((c) => c === null)) warnings.push('some_costs_unavailable');
  if (input.budgetKop !== null && input.budgetKop !== undefined && estimatedTotalKop !== null && estimatedTotalKop > input.budgetKop) warnings.push('budget_exceeded');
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
