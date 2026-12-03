import { describe,expect,it } from 'vitest';
import '../apps/extension/lenta-catalog-basket.js';
const basket=globalThis.LgaCatalogBasket;
describe('Lenta catalog-to-basket quantity helpers',()=>{
  it('parses basic package units to canonical quantity',()=>{
    expect(basket.parsePackage('0,5 кг')).toMatchObject({amount:500,unit:'g'});
    expect(basket.parsePackage('1.5 л')).toMatchObject({amount:1500,unit:'ml'});
    expect(basket.parsePackage('900 мл')).toMatchObject({amount:900,unit:'ml'});
    expect(basket.parsePackage('10 шт')).toMatchObject({amount:10,unit:'piece'});
  });
  it('handles explicit multipack labels but rejects ambiguous packaging text',()=>{
    expect(basket.parsePackage('2 x 500 г')).toMatchObject({amount:1000,unit:'g',packCount:2});
    expect(basket.parsePackage('6×200 мл')).toMatchObject({amount:1200,unit:'ml'});
    expect(basket.parsePackage('набор')).toBeNull();
    expect(basket.parsePackage('2 бутылки')).toBeNull();
  });
  it('parses recipe lines and keeps ingredient identity text intact',()=>{
    expect(basket.parseRecipeLine('картофеля — 500 г')).toMatchObject({ingredientName:'картофеля',amount:500,unit:'g'});
    expect(basket.parseRecipeLine('500 г картофеля')).toMatchObject({ingredientName:'картофеля',amount:500,unit:'g'});
    expect(basket.parseRecipeLine('1 кг куриного филе')).toMatchObject({ingredientName:'куриного филе',amount:1000,unit:'g'});
    expect(basket.parseRecipeLine('2 шт луковицы')).toMatchObject({ingredientName:'луковицы',amount:2,unit:'piece'});
    expect(basket.parseRecipeLine('соль по вкусу')).toBeNull();
  });
  it('scales parsed recipe quantities to the selected household size',()=>{
    expect(basket.scaleRecipeAmount(500,6,2)).toBe(166.7);
    expect(basket.scaleRecipeAmount(300,2,4)).toBe(600);
    expect(basket.scaleRecipeAmount(2,2,3)).toBe(3);
    expect(basket.scaleRecipeAmount(500,0,2)).toBeNull();
    expect(basket.scaleRecipeAmount(500,6,0)).toBeNull();
  });
  it('plans package counts and cost, converts units safely',()=>{
    const product={id:'p1',name:'Молоко 900 мл',packageDescription:'900 мл',priceKopecks:12990};
    expect(basket.planProduct(product,1500,'ml')).toMatchObject({status:'planned',packs:2,lineTotalKopecks:25980,excessAmount:300});
    expect(basket.planProduct({...product,packageDescription:'0,9 л'},500,'ml')).toMatchObject({status:'planned',packs:1,packAmount:900});
    expect(basket.planProduct({...product,packageDescription:'2 x 500 г'},800,'g')).toMatchObject({status:'planned',packs:1,packAmount:1000});
    expect(basket.planProduct({...product,packageDescription:'по весу'},500,'g').status).toBe('package-unknown');
    expect(basket.planProduct({...product,packageDescription:'12 шт'},500,'g').status).toBe('unit-incompatible');
  });
});