import { describe, expect, it } from 'vitest';
import { runCatalogPipeline } from '../src/catalog-pipeline.js';
import type { GroceryProduct } from '../src/catalog.js';
import type { BasketQuantityGroup } from '../src/basket-summary.js';
import type { CanonicalIngredient } from '../src/ingredients.js';
const ingredients:CanonicalIngredient[]=[{id:'tomato',displayName:'Томат',aliases:['помидор']}];
const groups:BasketQuantityGroup[]=[{ingredientId:'tomato',canonicalName:'Томат',total:500,unit:'g',status:'summed',lines:[]}];
const withoutStoreId=(product:GroceryProduct):GroceryProduct=>{const copy={...product};delete copy.storeId;return copy;};
const products:GroceryProduct[]=[
{id:'t1',name:'Synthetic tomatoes 500g',ingredientId:'tomato',packAmount:500,packUnit:'g',priceKopecks:12900,currency:'RUB',availability:'available',storeId:'s1',source:'fixture',verifiedAt:'2026-11-30T12:00:00Z'},
{id:'t2',name:'Synthetic tomatoes 1kg',ingredientId:'tomato',packAmount:1,packUnit:'kg',priceKopecks:19900,currency:'RUB',availability:'unknown',storeId:'s1',source:'fixture',verifiedAt:'2026-11-30T12:00:00Z'}];
describe('catalog pipeline',()=>{
it('validates, filters, matches and plans using synthetic fixture data',()=>{const r=runCatalogPipeline(groups,{products,fetchedAt:'2026-11-30T12:00:00Z',sourceId:'synthetic-fixture',storeId:'s1'},ingredients,{now:'2026-11-30T12:00:00Z'});expect(r.freshness).toBe('fresh');expect(r.validation.rejected).toHaveLength(0);expect(r.matches[0]?.candidates.length).toBe(2);expect(r.plans[0]?.lines[0]?.packs).toBe(1);expect(r.estimatedTotalKopecks).toBe(12900);});
it('suppresses cost estimate for stale snapshot',()=>{const r=runCatalogPipeline(groups,{products,fetchedAt:'2026-10-01T12:00:00Z',sourceId:'synthetic-fixture',storeId:'s1'},ingredients,{now:'2026-11-30T12:00:00Z'});expect(r.freshness).toBe('stale');expect(r.estimatedTotalKopecks).toBeUndefined();});
it('fails closed on invalid timestamp',()=>{const r=runCatalogPipeline(groups,{products,fetchedAt:'bad',sourceId:'fixture'},ingredients);expect(r.freshness).toBe('invalid-timestamp');expect(r.plans).toHaveLength(0);});
it('fails closed when the catalog timestamp is in the future',()=>{const r=runCatalogPipeline(groups,{products,fetchedAt:'2026-12-01T12:00:01Z',sourceId:'fixture'},ingredients,{now:'2026-12-01T12:00:00Z'});expect(r.freshness).toBe('invalid-timestamp');expect(r.plans).toHaveLength(0);expect(r.estimatedTotalKopecks).toBeUndefined();expect(r.warnings).toContain('Дата получения каталога находится в будущем; расчёт заблокирован');});
it('filters products from other store and products without a store assignment',()=>{const r=runCatalogPipeline(groups,{products:[{...products[0]!,storeId:'other'},withoutStoreId(products[1]!)],fetchedAt:'2026-11-30T12:00:00Z',sourceId:'fixture',storeId:'s1'},ingredients,{now:'2026-11-30T12:00:00Z'});expect(r.matches[0]?.status).toBe('no-products');expect(r.estimatedTotalKopecks).toBeUndefined();expect(r.warnings).toContain('Исключено товаров вне подтверждённого магазина: 2');});
it('does not expose a total when the catalog source identifier is missing',()=>{const r=runCatalogPipeline(groups,{products,fetchedAt:'2026-11-30T12:00:00Z',sourceId:'   ',storeId:'s1'},ingredients,{now:'2026-11-30T12:00:00Z'});expect(r.plans[0]?.status).toBe('planned');expect(r.estimatedTotalKopecks).toBeUndefined();expect(r.warnings).toContain('Не указан идентификатор источника каталога; расчёт стоимости заблокирован');});
it('treats a whitespace-only store identifier as no selected store',()=>{const r=runCatalogPipeline(groups,{products,fetchedAt:'2026-11-30T12:00:00Z',sourceId:'fixture',storeId:'   '},ingredients,{now:'2026-11-30T12:00:00Z'});expect(r.matches[0]?.status).toBe('no-products');expect(r.estimatedTotalKopecks).toBeUndefined();expect(r.warnings).toContain('Магазин не выбран: расчёт стоимости корзины заблокирован');});
it('does not estimate a store-specific basket when no store is selected',()=>{const r=runCatalogPipeline(groups,{products,fetchedAt:'2026-11-30T12:00:00Z',sourceId:'fixture'},ingredients,{now:'2026-11-30T12:00:00Z'});expect(r.matches[0]?.status).toBe('no-products');expect(r.estimatedTotalKopecks).toBeUndefined();expect(r.warnings).toContain('Магазин не выбран: расчёт стоимости корзины заблокирован');});
});
it('uses multi-SKU optimizer and reports combined cost only for verified prices',()=>{
 const mixed=[{...products[0]!,id:'t1',packAmount:400,priceKopecks:5000,verifiedAt:'2026-11-30T12:00:00Z'},{...products[1]!,id:'t2',packAmount:600,packUnit:'g' as const,availability:'available' as const,priceKopecks:9000,verifiedAt:'2026-11-30T12:00:00Z'}];
 const r=runCatalogPipeline([{...groups[0]!,total:1000}],{products:mixed,fetchedAt:'2026-11-30T12:00:00Z',sourceId:'synthetic-fixture',storeId:'s1'},ingredients,{now:'2026-11-30T12:00:00Z'});
 expect(r.plans[0]?.lines).toHaveLength(2);
 expect(r.plans[0]?.totalKopecks).toBe(14000);
 expect(r.estimatedTotalKopecks).toBe(14000);
});
it('does not expose total when any candidate prices are unverified',()=>{
 const unverified=products.map(p=>{const copy={...p};delete copy.verifiedAt;return copy;});
 const r=runCatalogPipeline(groups,{products:unverified,fetchedAt:'2026-11-30T12:00:00Z',sourceId:'synthetic-fixture',storeId:'s1'},ingredients,{now:'2026-11-30T12:00:00Z'});
 expect(r.plans[0]?.totalKopecks).toBeUndefined();
 expect(r.estimatedTotalKopecks).toBeUndefined();
});
