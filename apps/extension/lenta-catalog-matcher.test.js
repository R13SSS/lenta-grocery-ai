import { describe, expect, it } from 'vitest';
import { isProductVariantCompatible, isProductSemanticallyCompatible, detectProductVariants } from '../../packages/domain-recipes/src/product-variants.js';
import { CANONICAL_INGREDIENTS } from '../../packages/domain-recipes/src/ingredient-registry.js';
import { buildIngredientAliasIndex, resolveIngredientName } from '../../packages/domain-recipes/src/ingredients.js';

const aliasIndex=buildIngredientAliasIndex(CANONICAL_INGREDIENTS);
import './lenta-catalog-matcher.js';

globalThis.LgaRecipeDomain = Object.freeze({
  isProductVariantCompatible,isProductSemanticallyCompatible,detectProductVariants,
  resolveIngredientName:(name)=>resolveIngredientName(name,aliasIndex)
});
const matcher=globalThis.LgaCatalogMatcher;
describe('catalog ingredient title matcher',()=>{
  it('recognizes common Russian inflections and ё/е spelling',()=>{
    expect(matcher.score('Картофель молодой фасованный','картофеля — 500 г').score).toBe(100);
    expect(matcher.score('Филе куриное охлаждённое','1 кг куриного филе').score).toBe(100);
    expect(matcher.score('Молоко 2,5% пастеризованное','молока — 300 мл').score).toBe(100);
  });
  it('resolves reviewed Russian aliases to canonical ingredient identities',()=>{
    const potato=matcher.score('Картофель молодой фасованный','картошка');
    expect(potato.score).toBe(100);
    expect(potato.ingredientResolution).toBe('resolved');
    expect(potato.canonicalIngredientId).toBe('potato');
    expect(matcher.score('Молоко пастеризованное','молока').score).toBe(100);
  });
  it('does not present unresolved lexical matches as strong matches',()=>{
    const result=matcher.score('Куриное филе охлаждённое','неизвестное куриное филе');
    expect(result.score).toBeGreaterThan(0);
    expect(result.level).toBe('review');
    expect(result.ingredientResolution).toBe('unresolved');
  });
  it('returns review for unrelated or insufficient ingredient text',()=>{
    expect(matcher.score('Йогурт натуральный','неизвестный ингредиент').level).toBe('review');
    expect(matcher.score('Молоко','— 200 г').reason).toContain('Недостаточно данных');
  });
  it('penalizes product modifiers not requested by the recipe',()=>{
    expect(matcher.score('Курица копчёная','куриное филе').score).toBeLessThanOrEqual(35);
    expect(matcher.score('Клубника замороженная','свежая клубника').score).toBeLessThanOrEqual(35);
    expect(matcher.score('Молоко сгущённое','молоко для каши').score).toBeLessThanOrEqual(35);
    expect(matcher.score('Молоко сухое','молоко для каши').score).toBeLessThanOrEqual(35);
    expect(matcher.score('Молоко овсяное','обычное молоко').score).toBe(0);
    expect(matcher.score('Молоко овсяное','обычное молоко').compatible).toBe(false);
  });
  it('does not penalize a requested product form',()=>{
    expect(matcher.score('Паприка копчёная молотая','копчёная паприка').score).toBe(100);
    expect(matcher.score('Клубника замороженная','замороженная клубника').score).toBe(100);
  });
  it('reports ambiguous aliases for manual review rather than choosing a candidate',()=>{
    const original=globalThis.LgaRecipeDomain;
    try {
      globalThis.LgaRecipeDomain=Object.freeze({...original,resolveIngredientName:()=>({status:'ambiguous',candidates:[{ingredientId:'a',displayName:'Молоко'},{ingredientId:'b',displayName:'Молоко'}]})});
      const result=matcher.score('Молоко 2,5%','молоко');
      expect(result.level).toBe('review');
      expect(result.ingredientResolution).toBe('ambiguous');
      expect(result.candidates).toHaveLength(2);
    } finally {
      globalThis.LgaRecipeDomain=original;
    }
  });
  it('blocks explicit substitutes and processing forms through the shared domain guard',()=>{
    for(const [product,ingredient] of [
      ['Продукт сырный','сыр твёрдый'],
      ['Крабовые палочки','филе рыбы'],
      ['Молоко сухое','молоко'],
      ['Йогурт питьевой','йогурт натуральный'],
      ['Спред сливочный','сливочное масло'],
    ]){
      const result=matcher.score(product,ingredient);
      expect(result.score,product).toBe(0);
      expect(result.compatible,product).toBe(false);
      expect(result.level,product).toBe('review');
    }
  });
  it('allows the same explicit form when the recipe requests it',()=>{
    expect(matcher.score('Молоко сухое','сухое молоко').compatible).toBe(true);
    expect(matcher.score('Молоко сгущённое','сгущённое молоко').compatible).toBe(true);
  });
  it('explains partial matches without treating the score as probability',()=>{
    const result=matcher.score('Сыр твёрдый российский','твёрдый сыр');
    expect(result.level).toBe('high');
    expect(result.reason).toContain('Все ключевые слова');
  });
});
