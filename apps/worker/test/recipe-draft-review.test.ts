import { describe, expect, it } from 'vitest';
import { normalizeRecipeIngredients } from '../src/recipe-ingredient-normalizer.js';
import { assessRecipeDraft } from '../src/recipe-draft-review.js';

describe('recipe draft quality assessment', () => {
  it('marks a complete draft reviewable without approving or enabling calculations', () => {
    const ingredients = normalizeRecipeIngredients(['200 г риса', '1 шт. лука']);
    const check = assessRecipeDraft(ingredients, ['Промойте рис.', 'Сварите рис.'], 'Рис', 2, 20);
    expect(check).toMatchObject({
      state: 'reviewable', ingredientCount: 2, parsedCount: 2,
      calculationReady: false, blockingReasons: [], warnings: [],
    });
  });
  it('blocks ambiguous ingredients and warns about unknown quantities', () => {
    const ingredients = normalizeRecipeIngredients(['2-3 зубчика чеснока', 'морковь', 'соль по вкусу']);
    const check = assessRecipeDraft(ingredients, ['Приготовьте.'], 'Суп', null, null);
    expect(check).toMatchObject({
      state: 'needs_manual_review', ambiguousCount: 1, quantityUnknownCount: 1,
      toTasteCount: 1, calculationReady: false,
    });
    expect(check.blockingReasons).toContain('ambiguous_ingredients');
    expect(check.warnings).toContain('ingredient_quantities_incomplete');
    expect(check.warnings).toContain('servings_unknown');
    expect(check.warnings).toContain('time_unknown');
  });
  it('does not make instruction-free drafts reviewable', () => {
    const check = assessRecipeDraft(normalizeRecipeIngredients(['250 г муки']), [], 'Тесто', 4, 30);
    expect(check.state).toBe('missing_instructions');
    expect(check.blockingReasons).toContain('instructions_missing');
  });
  it('marks empty or malformed ingredients as manual review', () => {
    const check = assessRecipeDraft([], ['Шаг'], '', 1, 5);
    expect(check.state).toBe('needs_manual_review');
    expect(check.blockingReasons).toEqual(['title_missing', 'ingredients_missing']);
  });
});
