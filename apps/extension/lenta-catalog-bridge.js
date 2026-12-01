(() => {
  if(globalThis.LgaLentaCatalog) return;
  const request=(action,payload={})=>new Promise((resolve,reject)=>{
    chrome.runtime.sendMessage({type:'LGA_LENTA_CATALOG_REQUEST',action,payload},response=>{
      const error=chrome.runtime.lastError;
      if(error){reject(new Error(error.message));return;}
      if(!response?.ok){reject(new Error(response?.error||'Lenta API unavailable'));return;}
      resolve(response.data);
    });
  });
  globalThis.LgaLentaCatalog=Object.freeze({
    listStores:()=>request('listStores'),
    nearestStores:payload=>request('nearestStores',payload),
    searchProducts:payload=>request('searchProducts',payload),
    getProduct:payload=>request('getProduct',payload),
    listCategories:payload=>request('listCategories',payload),
    getCategoryProducts:payload=>request('getCategoryProducts',payload),
  });
})();
