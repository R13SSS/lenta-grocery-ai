(() => {
  if (window.__lgaReceiptHookInstalled) return;
  window.__lgaReceiptHookInstalled = true;
  const MATCH = /receipt|check|purchase|order|history|transaction|чек|покупк|заказ/i;
  const MARKER = 'LGA_RECEIPT_SESSION_DATA';
  const MAX_TEXT = 500000;
  const emit = (url, payload) => {
    try {
      if (!url || !MATCH.test(url) || !payload || typeof payload !== 'object') return;
      const text = JSON.stringify(payload);
      if (text.length > MAX_TEXT) return;
      window.postMessage({ source: MARKER, url: String(url).slice(0,240), payload }, location.origin);
    } catch { /* ignore malformed/non-JSON responses */ }
  };
  const nativeFetch = window.fetch;
  if (typeof nativeFetch === 'function') {
    window.fetch = function(...args) {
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
  XMLHttpRequest.prototype.open = function(method,url,...rest) {
    this.__lgaReceiptUrl = new URL(String(url),location.href).href;
    return nativeOpen.call(this,method,url,...rest);
  };
  XMLHttpRequest.prototype.send = function(...args) {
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
})();