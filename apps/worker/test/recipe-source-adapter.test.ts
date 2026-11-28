import { describe, expect, it } from 'vitest';
import { extractRecipeDraft } from '../src/recipe-source-adapter.js';

describe('schema.org recipe adapter', () => {
  it('finds Recipe nested in JSON-LD @graph and keeps it as an unapproved draft', () => {
    const result = extractRecipeDraft({ '@graph': [
      { '@type': 'WebSite', name: 'Example' },
      { '@type': ['Thing', 'https://schema.org/Recipe'], name: 'Овощной суп',
        recipeIngredient: ['2 моркови', '500 мл воды'], totalTime: 'PT35M',
        recipeYield: '4 порции', recipeInstructions: [{ '@type': 'HowToStep', text: 'Варить.' }],
        keywords: 'быстро, обед' }
    ] }, 'https://example.test/recipe');
    expect(result).not.toBeNull();
    expect(result?.title).toBe('Овощной суп');
    expect(result?.rawIngredients).toEqual(['2 моркови', '500 мл воды']);
    expect(result?.timeMinutes).toBe(35);
    expect(result?.servings).toBe(4);
    expect(result?.rawInstructions).toEqual(['Варить.']);
    expect(result?.tags).toEqual(['быстро', 'обед']);
    expect(result?.reviewRequired).toBe(true);
  });

  it('does not auto-approve, invent quantities or extract incomplete records', () => {
    const noIngredients = extractRecipeDraft({ '@type': 'Recipe', name: 'Dish' }, 'https://example.test');
    expect(noIngredients).toBeNull();
    const unknownTime = extractRecipeDraft({ '@type': 'Recipe', name: 'Dish', recipeIngredient: ['some food'], totalTime: 'PT20S' }, 'https://example.test');
    expect(unknownTime?.timeMinutes).toBeNull();
    expect(unknownTime?.rawIngredients).toEqual(['some food']);
    expect(unknownTime?.reviewRequired).toBe(true);
  });

  it('handles invalid JSON and missing recipe types', () => {
    expect(extractRecipeDraft('bad json', 'https://example.test')).toBeNull();
    expect(extractRecipeDraft({ '@type': 'Article', name: 'Recipe', recipeIngredient: ['x'] }, 'https://example.test')).toBeNull();
  });

  it('parses supported ISO durations and refuses unsafe or ambiguous values', () => {
    const result = extractRecipeDraft({ '@type': 'Recipe', name: 'Dish', recipeIngredient: ['x'], prepTime: 'PT10M', cookTime: 'PT15M' }, 'https://example.test');
    expect(result?.timeMinutes).toBe(25);
    const invalid = extractRecipeDraft({ '@type': 'Recipe', name: 'Dish', recipeIngredient: ['x'], totalTime: 'P2W' }, 'https://example.test');
    expect(invalid?.timeMinutes).toBeNull();
  });
  it('flattens nested HowToSection into ordered instruction steps', () => {
    const result = extractRecipeDraft({ '@type': 'Recipe', name: 'Паста', recipeIngredient: ['паста', 'сыр'],
      recipeInstructions: [{ '@type': 'HowToSection', name: 'Соус', itemListElement: [
        { '@type': 'HowToStep', text: 'Обжарьте лук на среднем огне.' },
        { '@type': 'HowToStep', text: 'Добавьте томаты и тушите десять минут.' },
      ] }] }, 'https://example.test/recipe');
    expect(result?.rawInstructions).toEqual(['Обжарьте лук на среднем огне.', 'Добавьте томаты и тушите десять минут.']);
    expect(result?.reviewRequired).toBe(true);
  });

  it('accepts image arrays containing ImageObject metadata and selects the first usable URL', () => {
    const result = extractRecipeDraft({ '@type': 'Recipe', name: 'Блюдо', recipeIngredient: ['ингредиент'],
      image: [{ '@type': 'ImageObject', name: 'Фото', contentUrl: 'https://example.test/recipe.jpg' }] }, 'https://example.test/recipe');
    expect(result?.imageUrl).toBe('https://example.test/recipe.jpg');
  });

  it('limits recursion depth and rejects oversized JSON-LD input', () => {
    let nested: unknown = { '@type': 'HowToStep', text: 'A sufficiently long step description.' };
    for (let i = 0; i < 10; i++) nested = { '@type': 'HowToSection', itemListElement: [nested] };
    const result = extractRecipeDraft({ '@type': 'Recipe', name: 'Блюдо', recipeIngredient: ['ингредиент'], recipeInstructions: [nested] }, 'https://example.test/recipe');
    expect(result?.rawInstructions).toEqual([]);
    expect(extractRecipeDraft(' '.repeat(200_001), 'https://example.test')).toBeNull();
  });
  it('rejects unsafe image and source URLs', () => {
    const unsafeImage = extractRecipeDraft({ '@type': 'Recipe', name: 'Блюдо', recipeIngredient: ['ингредиент'], image: 'javascript:alert(1)' }, 'https://example.test/recipe');
    expect(unsafeImage?.imageUrl).toBeNull();
    expect(extractRecipeDraft({ '@type': 'Recipe', name: 'Блюдо', recipeIngredient: ['ингредиент'] }, 'javascript:alert(1)')).toBeNull();
    const credentialUrl = extractRecipeDraft({ '@type': 'Recipe', name: 'Блюдо', recipeIngredient: ['ингредиент'], image: 'https://user:pass@example.test/photo' }, 'https://example.test/recipe');
    expect(credentialUrl?.imageUrl).toBeNull();
  });

});
