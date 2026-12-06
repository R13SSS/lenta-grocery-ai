(() => {
  if (window.__lgaReceiptHookInstalled) return;
  window.__lgaReceiptHookInstalled = true;
  const MATCH = /receipt|check|purchase|order|history|transaction|чек|покупк|заказ/i;
  const PURCHASES = /\/api-gateway\/v1\/purchases(?:\/details)?(?:\?|$)/i;
  const MARKER = 'LGA_RECEIPT_SESSION_DATA';
  const COMMAND = 'LGA_RECEIPT_IMPORT_COMMAND';
  const MAX_TEXT = 500000;
  let observedHeaders = null;
  let importRunning = false;
  const emit = (url, payload) => {
    try {
      if (!url || !payload || typeof payload !== 'object') return;
      const parsedUrl = new URL(String(url), location.href);
      if (parsedUrl.origin !== location.origin || !MATCH.test(parsedUrl.href)) return;
      const text = JSON.stringify(payload);
      if (text.length > MAX_TEXT) return;
      window.postMessage({ source: MARKER, url: String(url).slice(0,240), payload }, location.origin);
    } catch { /* ignore malformed/non-JSON responses */ }
  };
  const emitStatus = (type, message, details = {}) => {
    window.postMessage({ source: MARKER, type, message, details }, location.origin);
  };
  const readHeaders = (request, init) => {
    try {
      const pairs = [];
      const add = headers => {
        if (!headers) return;
        new Headers(headers).forEach((value, key) => pairs.push([key.toLowerCase(), value]));
      };
      if (request && typeof request === 'object' && request.headers) add(request.headers);
      if (init && init.headers) add(init.headers);
      const allowed = new Set(['accept','app-version','client','experiments','sessiontoken','session-token','x-session-token','deviceid','x-device-id','x-user-session-id','x-delivery-mode','x-domain','x-organization-id','x-platform','x-query-host','x-retail-brand']);
      const captured = Object.fromEntries(pairs.filter(([key]) => allowed.has(key) || key.startsWith('x-device-')));
      // Keep only Lenta SPA headers, including dynamic session identifiers, in memory.
      // Never persist them, post them to extension UI, or include them in diagnostics.
      const hasSessionToken = ['sessiontoken','session-token','x-session-token'].some(key => typeof captured[key] === 'string' && captured[key].length > 0);
      const hasDeviceId = ['deviceid','x-device-id'].some(key => typeof captured[key] === 'string' && captured[key].length > 0);
      if (hasSessionToken && hasDeviceId) {
        observedHeaders = captured;
      }
    } catch { /* non-standard request header shape */ }
  };
  const nativeFetch = window.fetch;
  if (typeof nativeFetch === 'function') {
    window.fetch = function(...args) {
      try {
        const requestUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url;
        const url = new URL(requestUrl,location.href);
        if (url.origin === location.origin && PURCHASES.test(url.pathname + url.search)) readHeaders(args[0],args[1]);
      } catch { /* ignore */ }
      const result = nativeFetch.apply(this,args);
      result.then(response => {
        try {
          const requestUrl = typeof args[0] === 'string' ? args[0] : args[0]?.url;
          const url = new URL(requestUrl,location.href);
          if (url.origin !== location.origin || !MATCH.test(url.href) || !/json/i.test(response.headers.get('content-type')||'')) return;
          response.clone().text().then(text => { if(text.length<=MAX_TEXT) emit(url.href,JSON.parse(text)); }).catch(()=>{});
        } catch { /* no capture for non-JSON */ }
      }).catch(()=>{});
      return result;
    };
  }
  const nativeOpen = XMLHttpRequest.prototype.open;
  const nativeSend = XMLHttpRequest.prototype.send;
  const nativeSetHeader = XMLHttpRequest.prototype.setRequestHeader;
  XMLHttpRequest.prototype.open = function(method,url,...rest) {
    // Instrumentation must never break the site's own request if a URL is unusual.
    try { this.__lgaReceiptUrl = new URL(String(url),location.href).href; }
    catch { this.__lgaReceiptUrl = ''; }
    this.__lgaReceiptHeaders = {};
    return nativeOpen.call(this,method,url,...rest);
  };
  XMLHttpRequest.prototype.setRequestHeader = function(name,value) {
    if (this.__lgaReceiptHeaders) this.__lgaReceiptHeaders[String(name).toLowerCase()] = String(value);
    return nativeSetHeader.call(this,name,value);
  };
  XMLHttpRequest.prototype.send = function(...args) {
    let isPurchasesRequest = false;
    try {
      if (this.__lgaReceiptUrl) {
        const requestUrl = new URL(this.__lgaReceiptUrl);
        isPurchasesRequest = requestUrl.origin === location.origin && PURCHASES.test(requestUrl.pathname + requestUrl.search);
      }
    } catch { /* do not interfere with the site's request */ }
    if (isPurchasesRequest) {
      const h=this.__lgaReceiptHeaders||{};
      const allowed=new Set(['accept','app-version','client','experiments','sessiontoken','session-token','x-session-token','deviceid','x-device-id','x-user-session-id','x-delivery-mode','x-domain','x-organization-id','x-platform','x-query-host','x-retail-brand']);
      const safe=Object.fromEntries(Object.entries(h).filter(([k])=>allowed.has(k)||k.startsWith('x-device-')));
      const hasSessionToken=['sessiontoken','session-token','x-session-token'].some(k=>typeof safe[k]==='string'&&safe[k].length>0);
      const hasDeviceId=['deviceid','x-device-id'].some(k=>typeof safe[k]==='string'&&safe[k].length>0);
      if(hasSessionToken&&hasDeviceId) observedHeaders=safe;
    }
    if (this.__lgaReceiptUrl && MATCH.test(this.__lgaReceiptUrl)) {
      this.addEventListener('load', function() {
        try {
          if (this.responseType === '' || this.responseType === 'text') {
            const text = this.responseText;
            if (text && text.length <= MAX_TEXT) emit(this.__lgaReceiptUrl,JSON.parse(text));
          } else if (this.responseType === 'json') emit(this.__lgaReceiptUrl,this.response);
        } catch { /* skip */ }
      }, {once:true});
    }
    return nativeSend.apply(this,args);
  };
  const nativeFetchForImport = nativeFetch;
  const formatDate = date => date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
  const fetchJson = async url => {
    const response = await nativeFetchForImport(url,{credentials:'include',headers:observedHeaders,signal:AbortSignal.timeout(15000)});
    if(!response.ok) throw new Error('HTTP '+response.status);
    return response.json();
  };
  const runImport = async () => {
    if(importRunning) return;
    if(!observedHeaders) {
      emitStatus('IMPORT_NEEDS_SESSION','Сначала откройте вкладку «Магазины» в истории покупок Ленты и дождитесь загрузки списка. После этого снова нажмите импорт.');
      return;
    }
    importRunning=true;
    try {
      const now=new Date(),endDate=formatDate(now),start=new Date(now);
      start.setFullYear(start.getFullYear()-1);
      const startDate=formatDate(start),limit=8,orders=[];
      emitStatus('IMPORT_PROGRESS','Запрашиваю список покупок за последний год…');
      for(let offset=0;offset<500;offset+=limit){
        const url=new URL('/api-gateway/v1/purchases',location.origin);
        url.search=new URLSearchParams({startDate,endDate,operationType:'all',limit:String(limit),offset:String(offset)}).toString();
        const data=await fetchJson(url.toString());
        const page=Array.isArray(data?.OrderList)?data.OrderList:[];
        orders.push(...page);
        if(page.length===0||orders.length>=500) break;
      }
      orders.splice(500);
      if(!orders.length) { emitStatus('IMPORT_COMPLETE','История покупок пустая за выбранный период.',{orders:0,receipts:0,failed:0}); return; }
      emitStatus('IMPORT_PROGRESS','Найдено '+orders.length+' покупок. Загружаю подробности…',{orders:orders.length});
      let cursor=0,failed=0,received=0;
      const workers=Array.from({length:Math.min(3,orders.length)},async()=>{
        while(cursor<orders.length){
          const order=orders[cursor++];
          if(!order?.Id){failed++;continue;}
          try{
            const detailUrl=new URL('/api-gateway/v1/purchases/details',location.origin);
            detailUrl.search=new URLSearchParams({id:String(order.Id)}).toString();
            const payload=await fetchJson(detailUrl.toString());
            emit(detailUrl.href,payload);
            received++;
          }catch{failed++;}
          if(cursor%8===0||cursor>=orders.length) emitStatus('IMPORT_PROGRESS','Обработано '+cursor+' из '+orders.length+' · успешно получено '+received+' деталей · ошибок '+failed,{orders:orders.length,processed:cursor,receipts:received,failed});
        }
      });
      await Promise.all(workers);
      emitStatus('IMPORT_COMPLETE','Импорт завершён. Детали получены '+received+' из '+orders.length+' покупок. Ошибок '+failed+'. Проверьте кандидаты и сохраните их вручную.',{orders:orders.length,receipts:received,failed});
    }catch(error){
      const message=String(error?.message||error);
      const hint=message.includes('HTTP 400')?' (Лента отклонила запрос: вернитесь в «История покупок → Магазины», дождитесь загрузки и повторите импорт.)':message.includes('HTTP 401')||message.includes('HTTP 403')?' (Сессия истекла или доступ ограничен — войдите в Ленту заново.)':'';
      emitStatus('IMPORT_FAILED','Не удалось загрузить историю покупок. '+message.slice(0,120)+hint);
    }finally{importRunning=false;}
  };
  window.addEventListener('message',event=>{
    if(event.source!==window||event.origin!==location.origin||!event.data||event.data.source!==COMMAND) return;
    if(event.data.action==='import') void runImport();
  });
})();