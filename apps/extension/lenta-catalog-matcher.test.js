import { describe, expect, it } from 'vitest';
import { isProductVariantCompatible, isProductSemanticallyCompatible, detectProductVariants } from '../packages/domain-recipes/src/product-variants.js';
import '../apps/extension/lenta-catalog-matcher.js';

globalThis.LgaRecipeDomain = Object.freeze({isProductVariantCompatible,isProductSemanticallyCompatible,detectProductVariants});
const matcher=globalThis.LgaCatalogMatcher;
describe('catalog ingredient title matcher',()=>{
  it('recognizes common Russian inflections and ё/е spelling',()=>{
    expect(matcher.score('Картофель молодой фасованный','картофеля — 500 г').score).toBe(100);
    expect(matcher.score('Филе куриное охлаждённое','1 кг куриного филе').score).toBe(100);
    expect(matcher.score('Молоко 2,5% пастеризованное','молока — 300 мл').score).toBe(100);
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
    expect(matcher.score('Молоко овсяное','обычное молоко').score).toBeLessThanOrEqual(35);
  });
  it('does not penalize a requested product form',()=>{
    expect(matcher.score('Паприка копчёная молотая','копчёная паприка').score).toBe(100);
    expect(matcher.score('Клубника замороженная','замороженная клубника').score).toBe(100);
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
