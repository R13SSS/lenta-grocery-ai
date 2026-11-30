import { describe, expect, it } from 'vitest';
import { applyReviewedIngredientMappings, IngredientMappingError, type IngredientLineMapping } from '../src/mapping.js';
import { normalizeRecipe } from '../src/normalize.js';
import type { CanonicalIngredient } from '../src/ingredients.js';

const dictionary: CanonicalIngredient[] = [
  { id: 'tomato', displayName: 'Помидор', aliases: ['томаты'] },
  { id: 'salt', displayName: 'Соль', aliases: [] },
];
const recipe = normalizeRecipe({
  id: 'r1', title: 'Суп', ingredientLines: ['2 шт. помидоров', 'соль по вкусу', 'перец по вкусу'],
});

describe('reviewed ingredient mapping', () => {
  it('only applies approved mappings and leaves suggestion/unmapped lines out of IDs', () => {
    const result = applyReviewedIngredientMappings(recipe, [
      { sourceLineKey: '2-шт-помидоров', ingredientId: 'tomato', status: 'approved', evidence: 'Reviewed source line manually' },
      { sourceLineKey: 'соль-по-вкусу', ingredientId: 'salt', status: 'suggested' },
    ], dictionary);
    expect(result.recipe.ingredientIds).toEqual(['tomato']);
    expect(result.lines.map((l) => l.status)).toEqual(['mapped', 'suggested', 'unresolved']);
    expect(result.unresolvedCount).toBe(1);
    expect(result.suggestedCount).toBe(1);
  });
  it('marks duplicate exact-line mappings as ambiguous, never picks one', () => {
    const rows: IngredientLineMapping[] = [
      { sourceLineKey: '2-шт-помидоров', ingredientId: 'tomato', status: 'approved', evidence: 'Reviewed' },
      { sourceLineKey: '2-шт-помидоров', ingredientId: 'salt', status: 'approved', evidence: 'Reviewed' },
    ];
    const result = applyReviewedIngredientMappings(recipe, rows, dictionary);
    expect(result.lines[0]?.status).toBe('ambiguous');
    expect(result.recipe.ingredientIds).toEqual([]);
  });
  it('rejects approval without evidence or against an unknown dictionary ID', () => {
    expect(() => applyReviewedIngredientMappings(recipe, [
      { sourceLineKey: '2-шт-помидоров', ingredientId: 'tomato', status: 'approved' },
    ], dictionary)).toThrow(IngredientMappingError);
    expect(() => applyReviewedIngredientMappings(recipe, [
      { sourceLineKey: '2-шт-помидоров', ingredientId: 'ghost', status: 'approved', evidence: 'Reviewed' },
    ], dictionary)).toThrow(IngredientMappingError);
  });
  it('keeps recipe lines intact, including original text and quantities', () => {
    const result = applyReviewedIngredientMappings(recipe, [], dictionary);
    expect(result.lines.map((l) => l.text)).toEqual(recipe.ingredients.map((l) => l.text));
  });
});
