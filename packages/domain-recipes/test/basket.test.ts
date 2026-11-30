import { describe, expect, it } from 'vitest';
import { buildBasketDraft } from '../src/basket.js';
import { normalizeRecipe } from '../src/normalize.js';
import { applyReviewedIngredientMappings } from '../src/mapping.js';
import type { CanonicalIngredient } from '../src/ingredients.js';

const dictionary: CanonicalIngredient[] = [
  { id: 'tomato', displayName: 'Томат', aliases: ['томаты'] },
  { id: 'salt', displayName: 'Соль', aliases: [] },
];
const mapped = [
  applyReviewedIngredientMappings(normalizeRecipe({ id: 'a', title: 'Meal A', servings: 2, ingredientLines: ['200 г томатов', 'соль'] }), [
    { sourceLineKey: '200-г-томатов', ingredientId: 'tomato', status: 'approved', evidence: 'Test fixture review' },
    { sourceLineKey: 'соль', ingredientId: 'salt', status: 'approved', evidence: 'Test fixture review' },
  ], dictionary),
  applyReviewedIngredientMappings(normalizeRecipe({ id: 'b', title: 'Meal B', servings: 2, ingredientLines: ['100 г томатов', 'масло'] }), [
    { sourceLineKey: '100-г-томатов', ingredientId: 'tomato', status: 'approved', evidence: 'Test fixture review' },
  ], dictionary),
];

describe('basket draft', () => {
  it('groups mapped ingredients across recipes and preserves repeated meal slots', () => {
    const draft = buildBasketDraft({ id: 'today', recipes: [{ recipeId: 'a' }, { recipeId: 'a' }, { recipeId: 'b' }] }, mapped, dictionary);
    expect(draft.ingredients).toHaveLength(2);
    const tomato = draft.ingredients.find((i) => i.ingredientId === 'tomato');
    expect(tomato?.recipeIds).toEqual(['a', 'b']);
    expect(tomato?.sourceLines.map((l) => l.text)).toEqual(['200 г томатов', '200 г томатов', '100 г томатов']);
    expect(draft.unresolved.map((line) => line.text)).toEqual(['масло']);
  });
  it('scales mapped ingredient lines and reports quantities that cannot be scaled', () => {
    const draft = buildBasketDraft({ id: 'scaled', recipes: [{ recipeId: 'a', servings: 4 }] }, mapped, dictionary);
    const tomato = draft.ingredients.find((item) => item.ingredientId === 'tomato');
    expect(tomato?.sourceLines[0]).toMatchObject({
      text: '200 г томатов',
      requiredText: '400 г томатов',
    });
    const salt = draft.ingredients.find((item) => item.ingredientId === 'salt');
    expect(salt?.sourceLines[0]).toMatchObject({ text: 'соль' });
    expect(draft.scalingWarnings).toContainEqual({
      recipeId: 'a',
      sourceLineKey: 'соль',
      reason: 'unparsed-quantity',
    });
  });
  it('fails closed when a previously approved ingredient is absent from the current dictionary', () => {
    const draft = buildBasketDraft({ id: 'stale-map', recipes: [{ recipeId: 'a' }] }, [mapped[0]!], []);
    expect(draft.ingredients).toEqual([]);
    expect(draft.unresolved.map((line) => line.text)).toEqual(['200 г томатов', 'соль']);
  });
  it('rejects empty plan and recipe identities', () => {
    expect(() => buildBasketDraft({ id: ' ', recipes: [] }, mapped, dictionary)).toThrow();
    expect(() => buildBasketDraft({ id: 'x', recipes: [{ recipeId: ' ' }] }, mapped, dictionary)).toThrow();
  });
  it('reports missing recipes and rejects invalid servings', () => {
    expect(buildBasketDraft({ id: 'x', recipes: [{ recipeId: 'gone' }] }, mapped, dictionary).missingRecipeIds).toEqual(['gone']);
    expect(() => buildBasketDraft({ id: 'x', recipes: [{ recipeId: 'a', servings: 0 }] }, mapped, dictionary)).toThrow();
  });
});
