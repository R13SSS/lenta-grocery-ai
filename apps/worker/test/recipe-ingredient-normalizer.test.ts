import { describe, expect, it } from 'vitest';
import { normalizeRecipeIngredient, normalizeRecipeIngredients } from '../src/recipe-ingredient-normalizer.js';

describe('conservative ingredient normalization', () => {
  it('converts explicit metric mass and volume to base units', () => {
    expect(normalizeRecipeIngredient('1,5 кг картофеля')).toMatchObject({ name:'картофеля',canonicalName:'картофель',quantity:1500,unit:'g',status:'parsed' });
    expect(normalizeRecipeIngredient('0.5 л молока')).toMatchObject({ name:'молока',canonicalName:'молоко',quantity:500,unit:'ml',status:'parsed' });
    expect(normalizeRecipeIngredient('250 грамм сахара')).toMatchObject({ name:'сахара',quantity:250,unit:'g',status:'parsed' });
    expect(normalizeRecipeIngredient('1 килограммов муки')).toMatchObject({ name:'муки',quantity:1000,unit:'g',status:'parsed' });
  });
  it('supports fractions and explicit count-unit forms', () => {
    expect(normalizeRecipeIngredient('1/2 шт. лимона')).toMatchObject({ name:'лимона',quantity:0.5,unit:'piece',status:'parsed' });
    expect(normalizeRecipeIngredient('2 штуки яйца')).toMatchObject({ name:'яйца',quantity:2,unit:'piece',status:'parsed' });
    expect(normalizeRecipeIngredient('3 зубчика чеснока')).toMatchObject({ name:'чеснока',quantity:3,unit:'piece',status:'parsed' });
    expect(normalizeRecipeIngredient('1 яйцо')).toMatchObject({ name:'яйцо',canonicalName:'яйцо',quantity:1,unit:'piece',status:'parsed' });
    expect(normalizeRecipeIngredient('2 яйца')).toMatchObject({ name:'яйцо',canonicalName:'яйцо',quantity:2,unit:'piece',status:'parsed' });
    expect(normalizeRecipeIngredient('3 яиц')).toMatchObject({ name:'яйцо',canonicalName:'яйцо',quantity:3,unit:'piece',status:'parsed' });
    expect(normalizeRecipeIngredient('2 яйца куриные')).toMatchObject({ name:'яйцо',canonicalName:'яйцо',quantity:2,unit:'piece',status:'parsed' });
    expect(normalizeRecipeIngredient('1/2 яйца')).toMatchObject({ name:'яйцо',canonicalName:'яйцо',quantity:0.5,unit:'piece',status:'parsed' });
  });
  it('recognizes taste suffixes rather than treating them as missing quantity', () => {
    expect(normalizeRecipeIngredient('соль по вкусу')).toMatchObject({ name:'соль',quantity:null,unit:'to_taste',status:'to_taste' });
    expect(normalizeRecipeIngredient('перец на вкус')).toMatchObject({ name:'перец',status:'to_taste' });
    expect(normalizeRecipeIngredient('немного перца')).toMatchObject({ name:'немного перца',status:'quantity_unknown' });
    expect(normalizeRecipeIngredient('морковь')).toMatchObject({ quantity:null,unit:null,status:'quantity_unknown' });
  });
  it('rejects ranges, invalid quantities and non-convertible kitchen measures', () => {
    expect(normalizeRecipeIngredient('2-3 зубчика чеснока').status).toBe('ambiguous');
    expect(normalizeRecipeIngredient('0 г соли').status).toBe('ambiguous');
    expect(normalizeRecipeIngredient('999999 кг муки').status).toBe('ambiguous');
    expect(normalizeRecipeIngredient('2 столовые ложки сахара').status).toBe('ambiguous');
    expect(normalizeRecipeIngredient('1 стакан воды').status).toBe('ambiguous');
  });
  it('returns a one-to-one ordered array for draft intake', () => {
    const result=normalizeRecipeIngredients(['200 г риса','масло']);
    expect(result.map(x=>x.status)).toEqual(['parsed','quantity_unknown']);
    expect(result[0]?.raw).toBe('200 г риса');
  });
});
