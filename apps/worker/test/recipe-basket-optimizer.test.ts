import { describe, expect, it } from 'vitest';
import { optimizeRecipeBasket, type BasketCandidate } from '../src/recipe-basket-optimizer.js';
import type { CatalogProduct } from '../src/lenta-catalog.js';

const NOW='2026-11-30T12:00:00.000Z', FRESH='2026-11-30T08:00:00.000Z';
function p(overrides:Partial<CatalogProduct>={}):CatalogProduct{return {
 id:'1',name:'Молоко 2,5%',imageUrl:null,imageLargeUrl:null,isWeight:false,packageLabel:'450г',grossGrams:450,
 unitPriceKop:5000,unitRegularPriceKop:5000,packPriceKop:5000,discountPercent:null,isPromo:false,isLoyaltyPrice:false,inStock:true,categoryId:4,...overrides
};}
function c(product:CatalogProduct,observedAt:string|null=FRESH,priceIsStale=false):BasketCandidate{return{product,observedAt,priceIsStale,relevance:0.9};}
describe('recipe basket optimizer',()=>{
 it('aggregates the same canonical ingredient across recipes before choosing package sizes',()=>{
  const result=optimizeRecipeBasket({now:NOW,demands:[
   {ingredientKey:'milk',ingredientName:'Молоко',requiredAmount:450,unit:'g',recipeIds:['r1']},
   {ingredientKey:'milk',ingredientName:'Молоко',requiredAmount:450,unit:'g',recipeIds:['r2']}
  ],candidatesByIngredient:{milk:[c(p({id:'small',packageLabel:'450г',unitPriceKop:5000,packPriceKop:5000})),c(p({id:'large',packageLabel:'900г',grossGrams:900,unitPriceKop:9000,packPriceKop:9000}))]}});
  expect(result.ingredients).toHaveLength(1);
  expect(result.ingredients[0]).toMatchObject({requiredAmount:900,totalKop:9000,status:'optimized'});
  expect(result.lines[0]).toMatchObject({productId:'large',packs:1,boughtAmount:900,excessAmount:0});
 });
 it('finds a cheaper mixed package-size combination within bounded search',()=>{
  const result=optimizeRecipeBasket({now:NOW,demands:[{ingredientKey:'rice',ingredientName:'Рис',requiredAmount:1400,unit:'g'}],candidatesByIngredient:{rice:[
   c(p({id:'500',name:'Рис 500г',packageLabel:'500г',grossGrams:500,unitPriceKop:4800,packPriceKop:4800})),
   c(p({id:'900',name:'Рис 900г',packageLabel:'900г',grossGrams:900,unitPriceKop:8000,packPriceKop:8000}))
  ]}});
  expect(result.ingredients[0]?.totalKop).toBe(12800);
  expect(result.ingredients[0]?.lines.map(x=>[x.productId,x.packs])).toEqual([['500',1],['900',1]]);
 });
 it('uses weighed goods as exact grams at per-kilogram price, not pack quantity',()=>{
  const result=optimizeRecipeBasket({now:NOW,demands:[{ingredientKey:'bananas',ingredientName:'Бананы',requiredAmount:500,unit:'g'}],candidatesByIngredient:{bananas:[c(p({id:'w',name:'Бананы весовые',isWeight:true,packageLabel:null,grossGrams:1200,unitPriceKop:45999,packPriceKop:55199}))]}});
  expect(result.ingredients[0]?.lines[0]).toMatchObject({productId:'w',isWeight:true,packs:0,boughtAmount:500,totalKop:23000,excessAmount:0});
 });
 it('does not use stale prices or fabricate costs',()=>{
  const result=optimizeRecipeBasket({now:NOW,demands:[{ingredientKey:'milk',ingredientName:'Молоко',requiredAmount:500,unit:'g'}],candidatesByIngredient:{milk:[c(p({id:'x',packageLabel:'450г'}),'2026-11-30T04:00:00.000Z',true)]}});
  expect(result.totalKop).toBeNull();
  expect(result.priceCoverage).toBe('none');
  expect(result.ingredients[0]?.status).toBe('unpriced');
 });
 it('reports unit conflicts for repeated canonical ingredient rather than merging incompatible quantities',()=>{
  const result=optimizeRecipeBasket({now:NOW,demands:[
   {ingredientKey:'oil',ingredientName:'Масло',requiredAmount:100,unit:'ml'},
   {ingredientKey:'oil',ingredientName:'Масло',requiredAmount:100,unit:'g'}
  ],candidatesByIngredient:{}});
  expect(result.ingredients[0]?.status).toBe('unit-conflict');
  expect(result.totalKop).toBeNull();
 });
});
