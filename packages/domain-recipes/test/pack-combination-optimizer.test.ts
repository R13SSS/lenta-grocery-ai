import { describe, expect, it } from 'vitest';
import { planPackCombination } from '../src/pack-combination-optimizer.js';
import type { ProductMatch } from '../src/product-matching.js';
const fresh = '2026-11-30T12:00:00Z';
const makeMatch=(required=1000):ProductMatch=>({ingredientId:'rice',canonicalName:'Рис',requiredAmount:required,requiredUnit:'g',status:'matched-candidates',candidates:[
 {product:{id:'small',name:'Рис 400 г',ingredientId:'rice',packAmount:400,packUnit:'g',priceKopecks:7000,currency:'RUB',availability:'available',verifiedAt:fresh},score:10,reasons:[]},
 {product:{id:'large',name:'Рис 1 кг',ingredientId:'rice',packAmount:1000,packUnit:'g',priceKopecks:15000,currency:'RUB',availability:'available',verifiedAt:fresh},score:10,reasons:[]},
 {product:{id:'mid',name:'Рис 600 г',ingredientId:'rice',packAmount:600,packUnit:'g',priceKopecks:9000,currency:'RUB',availability:'available',verifiedAt:fresh},score:10,reasons:[]},
]});
describe('bounded pack-combination optimizer',()=>{
 it('optimizes across multiple SKUs using confirmed cost first',()=>{
  const plan=planPackCombination(makeMatch(),{now:fresh});
  expect(plan.totalKopecks).toBe(15000);
  expect(plan.lines.map(l=>l.productId)).toEqual(['large']);
  expect(plan.lines.reduce((sum,l)=>sum+l.packs,0)).toBe(1);
  expect(plan.diagnostics.priceMode).toBe('verified');
 });
 it('supports combining pack sizes for lower total price than a single pack',()=>{
  const m=makeMatch(1000);
  m.candidates[0]!.product.priceKopecks=5000;
  m.candidates[1]!.product.priceKopecks=16000;
  m.candidates[2]!.product.priceKopecks=9000;
  const p=planPackCombination(m,{now:fresh});
  expect(p.totalKopecks).toBe(14000);
  expect(p.lines.length).toBe(2);
 });
 it('prioritizes fewer packages, then smaller excess without verified prices',()=>{
  const m=makeMatch(750);m.candidates.forEach(c=>{delete c.product.priceKopecks;delete c.product.verifiedAt;});
  const p=planPackCombination(m,{now:fresh});
  expect(p.diagnostics.priceMode).toBe('unverified');
  expect(p.lines.reduce((sum,l)=>sum+l.packs,0)).toBe(1);
  expect(p.lines.reduce((sum,l)=>sum+l.purchaseAmount,0)).toBe(1000);
  expect(p.totalKopecks).toBeUndefined();
 });
 it('does not price products whose availability is unknown',()=>{\n  const m=makeMatch();\n  m.candidates.forEach(c=>{c.product.availability='unknown';});\n  const p=planPackCombination(m,{now:fresh});\n  expect(p.diagnostics.priceMode).toBe('unverified');\n  expect(p.totalKopecks).toBeUndefined();\n  expect(p.status).toBe('price-missing');\n });\n it('does not trust stale, future, or invalid verification timestamps',()=>{
  const m=makeMatch();
  m.candidates[0]!.product.verifiedAt='2026-01-01T00:00:00Z';
  m.candidates[1]!.product.verifiedAt='2027-01-01T00:00:00Z';
  m.candidates[2]!.product.verifiedAt='not-a-date';
  const p=planPackCombination(m,{now:fresh});
  expect(p.diagnostics.priceMode).toBe('unverified');
  expect(p.totalKopecks).toBeUndefined();
 });
 it('reports the compute cap and still returns a deterministic fallback',()=>{
  const p=planPackCombination(makeMatch(50000),{now:fresh,maxCandidates:10,maxNodes:5,maxExtraPacks:1});
  expect(p.diagnostics.nodesVisited).toBeLessThanOrEqual(5);
  expect(p.diagnostics.searchTruncated).toBe(true);
  expect(p.lines.length).toBeGreaterThan(0);
 });
 it('rejects incompatible packaging units',()=>{
  const m:ProductMatch={ingredientId:'rice',canonicalName:'Рис',requiredAmount:100,requiredUnit:'g',status:'matched-candidates',candidates:[{product:{id:'x',name:'Bottle',ingredientId:'rice',packAmount:1,packUnit:'l',currency:'RUB',availability:'available'},score:1,reasons:[]}]};
  expect(planPackCombination(m).status).toBe('no-candidate');
 });
});
