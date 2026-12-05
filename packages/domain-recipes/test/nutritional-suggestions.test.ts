import { describe, expect, it } from 'vitest';
import { suggestNutritionalRecipes } from '../src/nutritional-suggestions.js';
import type { NutritionalRecipeCandidate, NutrientSignal } from '../src/nutritional-suggestions.js';

const signals: NutrientSignal[] = [
  { nutrient: 'omega3', status: 'underrepresented', confidence: 0.9, periodDays: 21 },
  { nutrient: 'fiber', status: 'underrepresented', confidence: 0.8, periodDays: 7 },
];
const candidates: NutritionalRecipeCandidate[] = [
  { recipeId: 'fish', title: 'Fish dinner', nutrientHighlights: ['omega3'], tasteScore: 40 },
  { recipeId: 'bean', title: 'Bean bowl', nutrientHighlights: ['fiber'], tasteScore: 90 },
  { recipeId: 'balanced', title: 'Mixed recipe', nutrientHighlights: ['omega3', 'fiber'], tasteScore: 60 },
  { recipeId: 'excluded', title: 'Excluded recipe', nutrientHighlights: ['omega3', 'fiber'], excluded: true },
  { recipeId: 'regular', title: 'Regular favorite', nutrientHighlights: ['vitaminC'], tasteScore: 100 },
];

describe('nutritional suggestions', () => {
  it('creates a separate optional short list, prioritizing coverage while honoring taste', () => {
    const result = suggestNutritionalRecipes(candidates, signals);
    expect(result.map((item) => item.recipeId)).toEqual(['balanced', 'bean']);
    expect(result[0]?.highlightedNutrients).toEqual(['omega3', 'fiber']);
    expect(result[0]?.reason).toContain('мягкая рекомендация');
  });
  it('does not suggest recipes when there are no supported signals', () => {
    expect(suggestNutritionalRecipes(candidates, [])).toEqual([]);
  });
  it('ignores low-confidence dietary-pattern signals', () => {
    expect(suggestNutritionalRecipes(candidates, [
      { nutrient: 'omega3', status: 'underrepresented', confidence: 0.2, periodDays: 14 },
    ])).toEqual([]);
  });
  it('respects the configured number of cards', () => {
    expect(suggestNutritionalRecipes(candidates, signals, { maxSuggestions: 1 })).toHaveLength(1);
  });
  it('validates signal data rather than silently accepting invalid confidence', () => {
    expect(() => suggestNutritionalRecipes(candidates, [
      { nutrient: 'omega3', status: 'underrepresented', confidence: 2, periodDays: 14 },
    ])).toThrow();
  });
});
