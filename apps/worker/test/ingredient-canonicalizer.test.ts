import { describe, expect, it } from 'vitest';
import { canonicalizeIngredientName, findIngredientDuplicates } from '../src/ingredient-canonicalizer.js';

describe('ingredient canonicalization', () => {
  it('maps common Russian aliases and case/ё variation to a stable key', () => {
    expect(canonicalizeIngredientName('Картошка')).toBe('картофель');
    expect(canonicalizeIngredientName('картофеля')).toBe('картофель');
    expect(canonicalizeIngredientName('Репчатый лук')).toBe('лук репчат');
    expect(canonicalizeIngredientName('Лука')).toBe('лук репчат');
    expect(canonicalizeIngredientName('Помидоры')).toBe('томат');
    expect(canonicalizeIngredientName('Воды')).toBe('вода');
    expect(canonicalizeIngredientName('водой')).toBe('вода');
    expect(canonicalizeIngredientName('Сливочное масло')).toBe('масло сливочное');
    expect(canonicalizeIngredientName('шампиньоны')).toBe('шампиньоны');
  });
  it('cleans unknown names without aggressive stemming or guesses', () => {
    expect(canonicalizeIngredientName('  Кунжутное   масло! ')).toBe('кунжутное масло');
    expect(canonicalizeIngredientName('творога')).toBe('творога');
  });
  it('marks duplicate groups merge-safe only for matching explicit units', () => {
    expect(findIngredientDuplicates([
      {name:'картошка',quantity:200,unit:'g',status:'parsed'},
      {name:'картофеля',quantity:300,unit:'g',status:'parsed'},
      {name:'Картофель',quantity:null,unit:null,status:'quantity_unknown'},
    ])).toEqual([{canonicalName:'картофель',indexes:[0,1,2],mergeSafe:false,totalQuantity:null}]);
    expect(findIngredientDuplicates([
      {name:'помидоры',quantity:100,unit:'g',status:'parsed'},
      {name:'томат',quantity:50,unit:'g',status:'parsed'},
    ])).toEqual([{canonicalName:'томат',indexes:[0,1],mergeSafe:true,totalQuantity:150}]);
    expect(findIngredientDuplicates([
      {name:'молоко',quantity:200,unit:'ml',status:'parsed'},
      {name:'молока',quantity:1,unit:'piece',status:'parsed'},
    ])[0]).toMatchObject({mergeSafe:false,totalQuantity:null});
  });
});
