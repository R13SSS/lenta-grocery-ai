import { describe, expect, it } from 'vitest';
import { detectProductVariants, isProductVariantCompatible } from '../src/product-variants.js';
import { matchProductsToBasket } from '../src/product-matching.js';
import type { BasketQuantityGroup } from '../src/basket-summary.js';
import type { GroceryProduct } from '../src/catalog.js';

const group: BasketQuantityGroup = {
 ingredientId:'milk', canonicalName:'Молоко', unit:'ml', total:250, status:'summed',
 lines:[{recipeId:'porridge',text:'250 мл молока',sourceLineKey:'milk'}],
};
const product=(id:string,name:string):GroceryProduct=>({id,name,ingredientId:'milk',packAmount:1000,packUnit:'ml',priceKopecks:10000,currency:'RUB',availability:'available'});
describe('automatic product variant guard',()=>{
 it('detects Cyrillic product modifiers independent of brand and punctuation',()=>{
  expect(detectProductVariants('Молоко шоколадное «Ферма»')).toContainEqual({kind:'flavored',token:'chocolate'});
  expect(detectProductVariants('Brand New 3.2% milk')).toEqual([]);
  expect(detectProductVariants('Йогурт клубничный')).toContainEqual({kind:'flavored',token:'berry'});
  expect(detectProductVariants('Курица копчёная')).toContainEqual({kind:'smoked',token:'smoked'});
 });
 it('keeps plain milk for porridge but rejects chocolate milk even if mis-mapped to milk',()=>{
  const results=matchProductsToBasket([group],[product('plain','Молоко 2,5%'),product('choc','Молоко шоколадное')]);
  expect(results[0]?.candidates.map(x=>x.product.id)).toEqual(['plain']);
 });
 it('allows a named variant when the recipe explicitly calls for it',()=>{
  const explicit={...group,lines:[{recipeId:'dessert',text:'250 мл шоколадного молока',sourceLineKey:'milk'}]};
  const results=matchProductsToBasket([explicit],[product('choc','Молоко шоколадное')]);
  expect(results[0]?.candidates.map(x=>x.product.id)).toEqual(['choc']);
 });
 it('rejects flavored and prepared variants that recipe context does not call for',()=>{
  expect(isProductVariantCompatible('Йогурт клубничный','Йогурт натуральный')).toBe(false);
  expect(isProductVariantCompatible('Курица копчёная','Курица для супа')).toBe(false);
  expect(isProductVariantCompatible('Молоко 3.2%','Каша на молоке')).toBe(true);
  expect(isProductVariantCompatible('Томаты консервированные','Свежие томаты в салате')).toBe(false);
  expect(isProductVariantCompatible('Замороженная клубника','Клубника в десерте')).toBe(false);\n  expect(isProductVariantCompatible('Напиток овсяный','Каша на молоке')).toBe(false);\n  expect(isProductVariantCompatible('Напиток овсяный','Каша на овсяном напитке')).toBe(true);\n  expect(isProductVariantCompatible('Овсяное молоко','Каша на молоке')).toBe(false);\n  expect(isProductVariantCompatible('Овсяное молоко','Каша на овсяном молоке')).toBe(true);
  expect(isProductVariantCompatible('Томатная паста','Паста томатная в соусе')).toBe(true);
 });
});
