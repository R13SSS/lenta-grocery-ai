import { describe, expect, it } from 'vitest';
import { runCatalogPipeline } from '../src/catalog-pipeline.js';
import type { GroceryProduct } from '../src/catalog.js';
import type { BasketQuantityGroup } from '../src/basket-summary.js';
import type { CanonicalIngredient } from '../src/ingredients.js';
const ingredients:CanonicalIngredient[]=[{id:'tomato',displayName:'Томат',aliases:['помидор']}];
const groups:BasketQuantityGroup[]=[{ingredientId:'tomato',canonicalName:'Томат',total:500,unit:'g',status:'summed',lines:[]}];
const products:GroceryProduct[]=[
{id:'t1',name:'Synthetic tomatoes 500g',ingredientId:'tomato',packAmount:500,packUnit:'g',priceKopecks:12900,currency:'RUB',availability:'available',storeId:'s1',source:'fixture',verifiedAt:'2026-11-30T12:00:00Z'},
{id:'t2',name:'Synthetic tomatoes 1kg',ingredientId:'tomato',packAmount:1,packUnit:'kg',priceKopecks:19900,currency:'RUB',availability:'unknown',storeId:'s1',source:'fixture',verifiedAt:'2026-11-30T12:00:00Z'}];
describe('catalog pipeline',()=>{
it('validates, filters, matches and plans using synthetic fixture data',()=>{const r=runCatalogPipeline(groups,{products,fetchedAt:'2026-11-30T12:00:00Z',sourceId:'synthetic-fixture',storeId:'s1'},ingredients,{now:'2026-11-30T12:00:00Z'});expect(r.freshness).toBe('fresh');expect(r.validation.rejected).toHaveLength(0);expect(r.matches[0]?.candidates.length).toBe(2);expect(r.plans[0]?.lines[0]?.packs).toBe(1);expect(r.estimatedTotalKopecks).toBe(12900);});
it('suppresses cost estimate for stale snapshot',()=>{const r=runCatalogPipeline(groups,{products,fetchedAt:'2026-10-01T12:00:00Z',sourceId:'synthetic-fixture'},ingredients,{now:'2026-11-30T12:00:00Z'});expect(r.freshness).toBe('stale');expect(r.estimatedTotalKopecks).toBeUndefined();});
it('fails closed on invalid timestamp',()=>{const r=runCatalogPipeline(groups,{products,fetchedAt:'bad',sourceId:'fixture'},ingredients);expect(r.freshness).toBe('invalid-timestamp');expect(r.plans).toHaveLength(0);});
it('filters products from other store',()=>{const r=runCatalogPipeline(groups,{products:[{...products[0]!,storeId:'other'}],fetchedAt:'2026-11-30T12:00:00Z',sourceId:'fixture',storeId:'s1'},ingredients,{now:'2026-11-30T12:00:00Z'});expect(r.matches[0]?.status).toBe('no-products');});
});