import { describe, expect, it } from 'vitest';
import { mergeRecipeIngredients, normalizeIngredientKey, planMeals, type StructuredRecipe } from '../src/meal-planner.js';

const makeRecipe = (id: string, patch: Partial<StructuredRecipe> = {}): StructuredRecipe => ({
  id, title: id,
  source: { sourceId: 'official-1', sourceTitle: 'Source title', sourceUrl: 'https://example.invalid/recipe', provenanceStatus: 'approved', contentPermission: 'link_only' },
  ingredients: [{ name: 'Картофель', normalizedKey: 'potato', quantity: 300, unit: 'g', category: 'vegetables' }],
  servings: 2, timeMinutes: 20, tags: ['quick'], estimatedCostPerServingKop: 12500,
  instructionsVerified: true, ...patch,
});

describe('deterministic meal planner', () => {
  it('only considers provenance-approved and instruction-verified records', () => {
    const records = [
      makeRecipe('ok'),
      makeRecipe('unapproved', { source: { sourceId: 's', sourceTitle: 's', sourceUrl: 'https://example.invalid', provenanceStatus: 'unverified', contentPermission: 'unknown' } }),
      makeRecipe('unverified-instructions', { instructionsVerified: false }),
    ];
    expect(planMeals(records, { days: 3, servings: 2 }).meals.map((r) => r.id)).toEqual(['ok']);
    expect(planMeals(records, { days: 3, servings: 2 }).warnings).toContain('not_enough_verified_recipes');
  });

  it('applies hard filters for cooking time and exclusions', () => {
    const records = [makeRecipe('fast'), makeRecipe('slow', { timeMinutes: 60 }), makeRecipe('meat', { ingredients: [{ name: 'Курица', normalizedKey: 'chicken', quantity: 100, unit: 'g', category: 'курица' }] })];
    const plan = planMeals(records, { days: 3, servings: 2, maxCookMinutes: 30, exclusions: ['курица'] });
    expect(plan.meals.map((r) => r.id)).toEqual(['fast']);
  });

  it('honors explicit likes before cost and time ranking', () => {
    const records = [makeRecipe('budget', { tags: ['economical'], estimatedCostPerServingKop: 5000 }), makeRecipe('preferred', { tags: ['quick'], estimatedCostPerServingKop: 8000 })];
    expect(planMeals(records, { days: 1, servings: 1, preferredTags: ['quick'] }).meals[0]?.id).toBe('preferred');
  });

  it('uses integer kopecks, never treats missing price as free', () => {
    const records = [makeRecipe('priced', { estimatedCostPerServingKop: 10001 }), makeRecipe('unknown-price', { estimatedCostPerServingKop: null })];
    const plan = planMeals(records, { days: 2, servings: 2 });
    expect(plan.estimatedTotalKop).toBe(20002);
    expect(plan.costCoverage).toBe('partial');
    expect(plan.warnings).toContain('some_costs_unavailable');
  });

  it('reports the budget as exceeded without pretending to optimize missing prices', () => {
    const plan = planMeals([makeRecipe('over', { estimatedCostPerServingKop: 90000 })], { days: 1, servings: 2, budgetKop: 100000 });
    expect(plan.estimatedTotalKop).toBe(180000);
    expect(plan.warnings).toContain('budget_exceeded');
  });

  it('deduplicates duplicate source IDs before selection', () => {
    const plan = planMeals([makeRecipe('duplicate'), makeRecipe('duplicate', { title: 'Same source entry, second record' })], { days: 2, servings: 1 });
    expect(plan.meals).toHaveLength(1);
    expect(plan.meals[0]?.id).toBe('duplicate');
  });

  it('excludes disliked and previously chosen recipes', () => {
    const plan = planMeals([makeRecipe('nope'), makeRecipe('also-no')], { days: 2, servings: 2, dislikedRecipeIds: ['nope'], previouslySelectedRecipeIds: ['also-no'] });
    expect(plan.meals).toHaveLength(0);
    expect(plan.warnings).toContain('no_recipes_match_constraints');
  });
});

describe('ingredient name normalization', () => {
  it('maps common Russian aliases to the same canonical key', () => {
    expect(normalizeIngredientKey('Картошка')).toBe('картофель');
    expect(normalizeIngredientKey('Картофель')).toBe('картофель');
    expect(normalizeIngredientKey('Куриная грудка')).toBe('куриное-филе');
    expect(normalizeIngredientKey('Филе курицы')).toBe('куриное-филе');
    expect(normalizeIngredientKey('Помидоры')).toBe('томат');
    expect(normalizeIngredientKey('Томаты')).toBe('томат');
  });
});
describe('ingredient key whitespace', () => {
  it('collapses repeated spaces and tabs before alias lookup', () => {
    expect(normalizeIngredientKey('Куриное   филе')).toBe('куриное-филе');
    expect(normalizeIngredientKey('Картошка \t\n')).toBe('картофель');
  });
});

describe('shared ingredient list', () => {
  it('scales quantities per recipe to requested servings and merges canonical keys', () => {
    const first = makeRecipe('one', { title: 'Soup', servings: 2, ingredients: [{ name: 'Картофель', normalizedKey: 'potato', quantity: 300, unit: 'g', category: 'vegetables' }] });
    const second = makeRecipe('two', { title: 'Side', servings: 4, ingredients: [{ name: 'Potatoes', normalizedKey: 'potato', quantity: 400, unit: 'g', category: 'vegetables' }] });
    const merged = mergeRecipeIngredients([first, second], 2);
    expect(merged.items).toHaveLength(1);
    expect(merged.items[0]).toMatchObject({ ingredientKey: 'potato', quantity: 500, unit: 'g' });
    expect(merged.items[0]?.usedIn).toHaveLength(2);
  });

  it('does not merge unlike units or collapse taste-only quantities', () => {
    const recipe = makeRecipe('units', { ingredients: [
      { name: 'Milk', normalizedKey: 'milk', quantity: 100, unit: 'ml', category: 'dairy' },
      { name: 'Milk powder', normalizedKey: 'milk', quantity: 20, unit: 'g', category: 'dairy' },
      { name: 'Salt', normalizedKey: 'salt', quantity: 1, unit: 'to_taste', category: 'spices' },
    ] });
    const merged = mergeRecipeIngredients([recipe], 2);
    expect(merged.items).toHaveLength(3);
    expect(merged.items.find((i) => i.unit === 'to_taste')?.quantity).toBeNull();
  });

  it('skips invalid recipe records instead of propagating bad values', () => {
    const bad = makeRecipe('bad', { servings: 0 });
    expect(mergeRecipeIngredients([bad], 2).warnings).toContain('invalid_recipe_skipped:bad');
  });
});
