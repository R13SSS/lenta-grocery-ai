importScripts('lenta-catalog-client.js');
const client=globalThis.LgaLentaCatalogClient.createClient();
const actions=new Set(['listStores','nearestStores','searchProducts','getProduct','listCategories','getCategoryProducts']);
chrome.runtime.onMessage.addListener((message,sender,sendResponse)=>{
  if(message?.type!=='LGA_LENTA_CATALOG_REQUEST'||!actions.has(message.action))return;
  if(!/^https:\/\/(?:www\.)?lenta\.com\//.test(sender?.url||'')){sendResponse({ok:false,error:'Request origin is not allowed'});return;}
  Promise.resolve().then(()=>client[message.action](message.payload||{})).then(data=>sendResponse({ok:true,data})).catch(error=>sendResponse({ok:false,error:String(error?.message||error)}));
  return true;
});
