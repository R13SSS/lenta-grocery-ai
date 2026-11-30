import type { Recipe, RecipePreferences, LearnedPreferences, RecipeScore, RecipeAlgorithmConfig } from './index.js';
import { rankRecipes } from './index.js';

export interface MealPlanRecommendation {
  recipes: readonly RecipeScore[];
  explanation: readonly string[];
}
/**
 * Selects a deterministic multi-meal set using personal recipe score plus a bounded
 * diversity bonus. Diversity is a bounded bonus that may alter selection order.
 */
export function recommendMealPlan(
  candidates: readonly Recipe[],
  slots: number,
  preferences: RecipePreferences = {},
  learned?: LearnedPreferences,
): MealPlanRecommendation {
  if (!Number.isInteger(slots) || slots < 0) throw new Error('slots must be a non-negative integer');
  const ranked = rankRecipes(candidates, preferences, learned, config);
  const scoreById = new Map(ranked.map((score) => [score.recipeId, score]));
  const selected: RecipeScore[] = [];
  const selectedIds = new Set<string>();
  const cuisines = new Set<string>();
  const tags = new Set<string>();
  while (selected.length < slots) {
    let best: Recipe | undefined;
    let bestScore = -Infinity;
    for (const recipe of candidates) {
      if (selectedIds.has(recipe.id)) continue;
      const base = scoreById.get(recipe.id)?.score;
      if (base === undefined) continue;
      const diversityStrength = typeof config.diversityStrength === 'number' && Number.isFinite(config.diversityStrength) && config.diversityStrength >= 0 && config.diversityStrength <= 10 ? config.diversityStrength / 5 : 1;\n      const cuisineBonus = recipe.cuisine && !cuisines.has(recipe.cuisine) ? 4 * diversityStrength : 0;
      const newTagCount = recipe.tags.filter((tag) => !tags.has(tag)).length;
      const diversityBonus = Math.min(6, newTagCount * 2) * diversityStrength;
      const effective = base + cuisineBonus + diversityBonus;
      if (effective > bestScore || (effective === bestScore && recipe.id.localeCompare(best?.id ?? '') < 0)) {
        best = recipe; bestScore = effective;
      }
    }
    if (!best) break;
    selectedIds.add(best.id);
    if (best.cuisine) cuisines.add(best.cuisine);
    best.tags.forEach((tag) => tags.add(tag));
    selected.push(scoreById.get(best.id)!);
  }
  const explanation = selected.length
    ? ['Сочетает личные предпочтения с небольшим бонусом за разнообразие кухни и тегов.']
    : ['Нет доступных рецептов под текущие ограничения.'];
  return { recipes: selected, explanation };
}
