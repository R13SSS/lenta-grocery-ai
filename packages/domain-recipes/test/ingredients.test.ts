import { describe, expect, it } from 'vitest';
import { buildIngredientAliasIndex, resolveIngredientName, IngredientDictionaryError, type CanonicalIngredient } from '../src/ingredients.js';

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
});
