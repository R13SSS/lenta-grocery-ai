(() => {
  if (globalThis.LgaLentaCatalogClient) return;
  const API_BASE='https://integration.api.lenta.com';
  const CHANNELS=new Set(['cc','lo','locc','utk','b2b','ozn']);
  const positiveInteger=(value,label)=>{if(!Number.isInteger(value)||value<1)throw new TypeError(label+' must be a positive integer');return value;};
  const text=(value)=>typeof value==='string'?value.trim():'';
  const price=(value)=>Number.isInteger(value)&&value>=0?value:undefined;
  const parsePackageDescription=value=>{if(typeof value!=='string')return null;const normalized=value.trim().replace(/,/g,'.');const multipack=/^(\d+)\s*[x×*]\s*(\d+(?:\.\d+)?)\s*(кг|kg|г|гр|g|л|l|мл|ml|шт\.?|штук|штука|pcs)\.?$/iu.exec(normalized);const single=/^(\d+(?:\.\d+)?)\s*(кг|kg|г|гр|g|л|l|мл|ml|шт\.?|штук|штука|pcs)\.?$/iu.exec(normalized);const m=multipack||single;if(!m)return null;const count=multipack?Number(m[1]):1,amount=Number(multipack?m[2]:m[1]),unit=(multipack?m[3]:m[2]).toLocaleLowerCase('ru-RU').replace(/\.$/,'');if(!Number.isFinite(count)||count<=0||!Number.isFinite(amount)||amount<=0)return null;const mapped=['кг','kg'].includes(unit)?{packAmount:amount*1000,packUnit:'g'}:['г','гр','g'].includes(unit)?{packAmount:amount,packUnit:'g'}:['л','l'].includes(unit)?{packAmount:amount*1000,packUnit:'ml'}:['мл','ml'].includes(unit)?{packAmount:amount,packUnit:'ml'}:['шт','штук','штука','pcs'].includes(unit)?{packAmount:amount,packUnit:'piece'}:null;if(!mapped)return null;return{...mapped,packAmount:mapped.packAmount*count,packCount:count,sourceText:value};};
  const normalizeProduct=(raw,storeId)=>{
    if(!raw||typeof raw!=='object'||raw.id===undefined||typeof raw.name!=='string')return null;
    const prices=raw.prices&&typeof raw.prices==='object'?raw.prices:{};
    const weight=raw.weight&&typeof raw.weight==='object'?raw.weight:{};
    return {id:String(raw.id),name:raw.name,storeId,priceKopecks:price(prices.price),regularPriceKopecks:price(prices.priceRegular),discountPercent:Number.isFinite(prices.discountPercentage)?prices.discountPercentage:undefined,loyaltyCardPrice:prices.isLoyaltyCardPrice===true,promo:prices.isPromoactionPrice===true,packageDescription:text(weight.package)||undefined,parsedPackage:parsePackageDescription(text(weight.package)),count:Number.isFinite(raw.count)?raw.count:undefined,categoryId:raw.categoryId===undefined?undefined:String(raw.categoryId),productUrl:typeof raw.slug==='string'&&raw.slug?'https://lenta.com/product/'+raw.slug+'-'+raw.id+'/':undefined};
  };
  const makeUrl=(path,params)=>{const url=new URL(API_BASE+path);url.searchParams.set('retailBrand','lo');Object.entries(params||{}).forEach(([key,value])=>{if(value!==undefined&&value!==null&&value!=='')url.searchParams.set(key,String(value));});return url.toString();};
  const createClient=(fetchImpl=globalThis.fetch)=>{
    if(typeof fetchImpl!=='function')throw new TypeError('fetch implementation is required');
    const get=async(path,params)=>{const response=await fetchImpl(makeUrl(path,params),{method:'GET',headers:{Accept:'application/json'}});if(!response||!response.ok)throw new Error('Lenta API request failed'+(response?' ('+response.status+')':''));return response.json();};
    const store=(value)=>positiveInteger(value,'storeId');
    const parseChannel=(value='lo')=>{if(!CHANNELS.has(value))throw new TypeError('unsupported channel');return value;};
    const page=(limit=20,offset=0)=>{if(!Number.isInteger(limit)||limit<1||limit>50)throw new RangeError('limit must be 1..50');if(!Number.isInteger(offset)||offset<0)throw new RangeError('offset must be non-negative');return{limit,offset};};
    const listStores=async()=>{const data=await get('/v1/stores',{});return Array.isArray(data?.stores)?data.stores:[];};
    const nearestStores=async({latitude,longitude,count=5}={})=>{if(!Number.isFinite(latitude)||latitude<-90||latitude>90||!Number.isFinite(longitude)||longitude<-180||longitude>180)throw new RangeError('invalid coordinates');if(!Number.isInteger(count)||count<1||count>20)throw new RangeError('count must be 1..20');const data=await get('/v1/stores/nearest/hub',{latitude,longitude,retailBrand:'lo'});return(Array.isArray(data?.hubs)?data.hubs:[]).slice(0,count);};
    const searchProducts=async({query,storeId,channel:ch='lo',limit=20,offset=0}={})=>{const q=text(query);if(!q)throw new TypeError('query is required');const sid=store(storeId),c=parseChannel(ch),p=page(limit,offset);const data=await get('/catalog/v1/items',{stores:sid,channel:c,query:q,limit:p.limit,offset:p.offset});return{total:Number.isInteger(data?.total)&&data.total>=0?data.total:0,offset:p.offset,products:(Array.isArray(data?.items)?data.items:[]).map(item=>normalizeProduct(item,sid)).filter(Boolean)};};
    const getProduct=async({productId,storeId,channel:ch='lo'}={})=>{const id=positiveInteger(productId,'productId'),sid=store(storeId),c=parseChannel(ch);const data=await get('/catalog/v1/items/'+id,{stores:sid,channel:c});return normalizeProduct(data,sid);};
    const listCategories=async({storeId,channel:ch='lo',parentId}={})=>{const sid=store(storeId),c=parseChannel(ch),params={stores:sid,channel:c};if(parentId===undefined)params.levels=1;else params.parentId=positiveInteger(parentId,'parentId');const data=await get('/catalog/v1/categories',params);return Array.isArray(data?.categories)?data.categories:[];};
    const getCategoryProducts=async({categoryId,storeId,channel:ch='lo',limit=20,offset=0}={})=>{const id=positiveInteger(categoryId,'categoryId'),sid=store(storeId),c=parseChannel(ch),p=page(limit,offset);const data=await get('/catalog/v1/items',{stores:sid,channel:c,categoryId:id,limit:p.limit,offset:p.offset});return{total:Number.isInteger(data?.total)&&data.total>=0?data.total:0,offset:p.offset,products:(Array.isArray(data?.items)?data.items:[]).map(item=>normalizeProduct(item,sid)).filter(Boolean)};};
    return Object.freeze({listStores,nearestStores,searchProducts,getProduct,listCategories,getCategoryProducts,parsePackageDescription});
  };
  globalThis.LgaLentaCatalogClient=Object.freeze({createClient,normalizeProduct,parsePackageDescription});
})();
