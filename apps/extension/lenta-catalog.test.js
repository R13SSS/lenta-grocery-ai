import { describe, expect, it } from 'vitest';
import './lenta-catalog-client.js';

const clientFactory=globalThis.LgaLentaCatalogClient.createClient;
const product={id:123,name:'Молоко 2,5%',slug:'moloko-25',categoryId:7,count:12,prices:{price:12990,priceRegular:15990,discountPercentage:19,isLoyaltyCardPrice:true,isPromoactionPrice:true},weight:{package:'900 мл'}};

describe('Lenta Integration API adapter',()=>{
  it('searches with store, channel and explicit retailBrand and normalizes product price metadata',async()=>{
    const calls=[];
    const fakeFetch=async(url,options)=>{calls.push({url,options});return{ok:true,status:200,json:async()=>({total:1,items:[product]})};};
    const api=clientFactory(fakeFetch);
    const result=await api.searchProducts({query:'молоко',storeId:71,channel:'lo',limit:10,offset:0});
    const url=new URL(calls[0].url);
    expect(url.pathname).toBe('/catalog/v1/items');
    expect(url.searchParams.get('stores')).toBe('71');
    expect(url.searchParams.get('channel')).toBe('lo');
    expect(url.searchParams.get('retailBrand')).toBe('lo');
    expect(url.searchParams.get('query')).toBe('молоко');
    expect(result.total).toBe(1);
    expect(result.products[0]).toMatchObject({id:'123',name:'Молоко 2,5%',storeId:71,priceKopecks:12990,regularPriceKopecks:15990,packageDescription:'900 мл',productUrl:'https://lenta.com/product/moloko-25-123/'});
  });
  it('parses only unambiguous product package sizes',()=>{
    expect(globalThis.LgaLentaCatalogClient.parsePackageDescription('0,5 кг')).toMatchObject({packAmount:500,packUnit:'g'});
    expect(globalThis.LgaLentaCatalogClient.parsePackageDescription('900 мл')).toMatchObject({packAmount:900,packUnit:'ml'});
    expect(globalThis.LgaLentaCatalogClient.parsePackageDescription('2 x 500 г')).toMatchObject({packAmount:1000,packUnit:'g',packCount:2});
    expect(globalThis.LgaLentaCatalogClient.parsePackageDescription('набор')).toBeNull();
    expect(globalThis.LgaLentaCatalogClient.parsePackageDescription('по весу')).toBeNull();
  });
  it('supports Russian piece unit spellings',()=>{
    expect(globalThis.LgaLentaCatalogClient.parsePackageDescription('1 штука')).toMatchObject({packAmount:1,packUnit:'piece'});
    expect(globalThis.LgaLentaCatalogClient.parsePackageDescription('5 штук')).toMatchObject({packAmount:5,packUnit:'piece'});
  });
  it('gets stores and category data with safe defaults',async()=>{
    const fakeFetch=async url=>({ok:true,status:200,json:async()=>url.includes('/v1/stores')?{stores:[{id:1}]}:{categories:[{id:9}]}});
    const api=clientFactory(fakeFetch);
    expect(await api.listStores()).toEqual([{id:1}]);
    expect(await api.listCategories({storeId:71})).toEqual([{id:9}]);
  });
  it('rejects invalid store IDs, channels, blank queries, and oversized pages before network',async()=>{
    let calls=0;
    const api=clientFactory(async()=>{calls++;return {ok:true,status:200,json:async()=>({})};});
    await expect(api.searchProducts({query:'milk',storeId:0})).rejects.toThrow();
    await expect(api.searchProducts({query:'milk',storeId:71,channel:'bogus'})).rejects.toThrow();
    await expect(api.searchProducts({query:' ',storeId:71})).rejects.toThrow();
    await expect(api.searchProducts({query:'milk',storeId:71,limit:51})).rejects.toThrow();
    expect(calls).toBe(0);
  });
  it('surfaces HTTP failures without treating them as empty catalog results',async()=>{
    const api=clientFactory(async()=>({ok:false,status:403,json:async()=>({})}));
    await expect(api.searchProducts({query:'milk',storeId:71})).rejects.toThrow('403');
  });
});
