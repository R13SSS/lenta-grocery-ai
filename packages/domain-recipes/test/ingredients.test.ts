import { describe, expect, it } from 'vitest';
import { buildIngredientAliasIndex, resolveIngredientName, ingredientClassesForCompatibility, IngredientDictionaryError, type CanonicalIngredient, type IngredientDietClass } from '../src/ingredients.js';

const dictionary: CanonicalIngredient[] = [
  { id: 'tomato', displayName: 'Помидор', aliases: ['томаты', 'томат'] },
  { id: 'milk', displayName: 'Молоко', aliases: ['молоко коровье'] },
  { id: 'olive-oil', displayName: 'Оливковое масло', aliases: ['масло оливковое'] },
];

describe('canonical ingredient alias lookup', () => {
  const index = buildIngredientAliasIndex(dictionary);
  it('resolves reviewed aliases case- and punctuation-insensitively', () => {
    expect(resolveIngredientName(' ТОМАТЫ! ', index)).toEqual({ status: 'resolved', ingredientId: 'tomato', displayName: 'Помидор' });
  });
  it('does not resolve unknown names or quantity-bearing source lines', () => {
    expect(resolveIngredientName('помидоры черри', index)).toEqual({ status: 'unresolved' });
    expect(resolveIngredientName('2 шт. томата', index)).toEqual({ status: 'unresolved' });
  });
  it('returns explicit ambiguity rather than selecting a collision', () => {
    const ambiguous = buildIngredientAliasIndex([
      { id: 'a', displayName: 'Крем', aliases: ['сливки'] },
      { id: 'b', displayName: 'Крем', aliases: ['крем для кофе'] },
    ]);
    expect(resolveIngredientName('крем', ambiguous)).toEqual({
      status: 'ambiguous', candidates: [{ ingredientId: 'a', displayName: 'Крем' }, { ingredientId: 'b', displayName: 'Крем' }],
    });
  });
  it('rejects duplicate IDs and blank aliases', () => {
    expect(() => buildIngredientAliasIndex([{ id: 'a', displayName: 'X', aliases: [] }, { id: 'a', displayName: 'Y', aliases: [] }]))
      .toThrow(IngredientDictionaryError);
    expect(() => buildIngredientAliasIndex([{ id: 'a', displayName: 'X', aliases: [' '] }]))
      .toThrow(IngredientDictionaryError);
  });
  it('exports compatibility classes with unknown as the safe default', () => {
    const classes = ingredientClassesForCompatibility(dictionary);
    expect(classes.tomato).toBe('unknown');
    expect(classes.milk).toBe('unknown');
  });
  it('requires review evidence for known diet classifications', () => {
    const reviewed: CanonicalIngredient[] = [
      { id: 'milk', displayName: 'Молоко', aliases: [], dietClass: 'dairy', dietClassReviewed: true, dietClassEvidence: 'Verified ingredient type' },
    ];
    expect(ingredientClassesForCompatibility(reviewed)).toEqual({ milk: 'dairy' });
    expect(() => ingredientClassesForCompatibility([{ id: 'milk', displayName: 'Молоко', aliases: [], dietClass: 'dairy' }]))
      .toThrow(IngredientDictionaryError);
    expect(() => buildIngredientAliasIndex([{ id: 'milk', displayName: 'Молоко', aliases: [], dietClass: 'dairy' }]))
      .toThrow(IngredientDictionaryError);
  });
  it('rejects invalid runtime classification values', () => {
    expect(() => ingredientClassesForCompatibility([{ id: 'x', displayName: 'X', aliases: [], dietClass: 'wood' as never }]))
      .toThrow(IngredientDictionaryError);
  });

});
