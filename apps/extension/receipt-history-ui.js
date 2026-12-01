(() => {
  if (document.getElementById('lga-receipt-widget')) return;
  const core=globalThis.LgaReceiptCore;
  if(!core) return;
  const host=document.createElement('div'),shadow=host.attachShadow({mode:'closed'});
  host.id='lga-receipt-widget';
  shadow.innerHTML=`
    <style>
      *{box-sizing:border-box;font-family:Inter,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
      .launcher{position:fixed;right:22px;bottom:86px;z-index:2147483647;border:1px solid #222;border-radius:999px;background:#242424;color:#fff;padding:12px 16px;font-size:13px;font-weight:700;box-shadow:0 6px 24px #0002;cursor:pointer}
      .panel{position:fixed;right:18px;bottom:138px;width:min(410px,calc(100vw - 32px));max-height:min(70vh,620px);overflow:auto;background:#fff;color:#202124;z-index:2147483647;border:1px solid #ddd;border-radius:18px;box-shadow:0 15px 50px #0003;display:none;padding:16px}
      .panel.open{display:block}.header{display:flex;justify-content:space-between;align-items:center;margin-bottom:12px}.header h2{margin:0;font-size:17px}.close{border:0;background:#eee;border-radius:50%;width:30px;height:30px;font-size:18px;cursor:pointer}
      .info{font-size:12px;line-height:1.5;color:#676b70;margin:0 0 12px}.btn{border:0;border-radius:10px;padding:11px 12px;font-size:12px;font-weight:700;cursor:pointer}.primary{background:#ffcf32;color:#171717}.secondary{background:#eee;color:#333}.actions{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}.status{background:#f6f7f8;border-radius:11px;padding:10px;font-size:12px;color:#555;line-height:1.45;white-space:pre-wrap;margin:10px 0}.list{display:grid;gap:8px;margin-top:12px}.receipt{border:1px solid #eee;border-radius:12px;padding:11px}.receipt h3{margin:0 0 6px;font-size:13px}.receipt p{margin:0;font-size:11px;color:#666;line-height:1.45}.receipt .amount{font-weight:750;color:#202124;margin:5px 0}.foot{font-size:10px;color:#999;margin-top:12px}
    </style>
    <button class="launcher" type="button">🧾 История покупок</button>
    <section class="panel" role="dialog" aria-label="История покупок"><div class="header"><h2>История покупок</h2><button class="close" type="button">×</button></div>
    <p class="info">Сбор работает только локально. Откройте страницу истории чеков/покупок на сайте Ленты. Расширение проверяет видимые данные страницы и подходящие JSON-ответы сессии. Найденные данные покажет перед сохранением.</p>
    <div class="actions"><button class="btn primary" id="import-api">Загрузить историю Ленты</button><button class="btn primary" id="scan">Сканировать текущую страницу</button><button class="btn secondary" id="save">Сохранить найденное</button><button class="btn secondary" id="saved">Мои сохранённые</button><button class="btn secondary" id="export">Экспорт CSV</button><button class="btn secondary" id="refresh">Обновить</button></div>
    <div class="status" id="status">Можно загрузить историю покупок напрямую с сайта Ленты — без ручного открытия каждого чека.</div><div class="list" id="list"></div>
    <p class="foot">Сохраняются только нормализованные позиции чеков: названия, суммы, дата и количество. Никакие данные не отправляются на сервер.</p></section>`;
  const panel=shadow.querySelector('.panel'),status=shadow.querySelector('#status'),list=shadow.querySelector('#list');
  let staged=[];
  const fmt=(kopecks)=>kopecks===null?'Сумма неизвестна':(kopecks/100).toLocaleString('ru-RU',{style:'currency',currency:'RUB'});
  const render=records=>{
    list.innerHTML=records.map(r=>'<article class="receipt"><h3>'+escapeHtml(r.date?new Date(r.date).toLocaleString('ru-RU'):'Чек без даты')+'</h3><p>'+r.items.length+' позиций · '+escapeHtml(r.source)+'</p><div class="amount">'+fmt(r.totalKopecks)+'</div><p>'+r.items.slice(0,5).map(i=>escapeHtml(i.name)+' — '+fmt(i.priceKopecks)).join('<br>')+(r.items.length>5?'…':'')+'</p></article>').join('');
  };
  const escapeHtml=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const load=async()=>{try{const data=await chrome.storage.local.get(['lgaReceiptCandidates','lgaReceiptHistory']);const candidates=Array.isArray(data.lgaReceiptCandidates)?data.lgaReceiptCandidates:[],history=Array.isArray(data.lgaReceiptHistory)?data.lgaReceiptHistory:[];staged=candidates;status.textContent='Обнаружено в сессии: '+candidates.length+' · сохранено локально: '+history.length+'. Сначала проверьте список, затем нажмите «Сохранить найденное».';render(candidates);}catch(error){status.textContent='Не удалось загрузить локальную историю.';void globalThis.LgaDiagnostics?.error('RECEIPT_HISTORY_READ_FAILED','Ошибка чтения локальных чеков',error);}};
  const showSaved=async()=>{try{const data=await chrome.storage.local.get('lgaReceiptHistory'),history=Array.isArray(data.lgaReceiptHistory)?data.lgaReceiptHistory:[];staged=history;status.textContent='Локально сохранено '+history.length+' чеков. История не отправляется на сервер.';render(history);}catch(error){status.textContent='Не удалось прочитать сохранённую историю.';void globalThis.LgaDiagnostics?.error('RECEIPT_HISTORY_READ_FAILED','Ошибка чтения сохранённых чеков',error);}};
  const exportCsv=async()=>{try{const data=await chrome.storage.local.get('lgaReceiptHistory'),history=Array.isArray(data.lgaReceiptHistory)?data.lgaReceiptHistory:[];if(!history.length){status.textContent='Нет сохранённых чеков для экспорта.';return;}const q=value=>'"'+String(value??'').replace(/"/g,'""')+'"';const rows=[['Receipt ID','Date','Total RUB','Product','Item RUB','Quantity','Unit']];history.forEach(r=>(r.items||[]).forEach(item=>rows.push([r.id,r.date||'',r.totalKopecks===null?'':new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2}).format(r.totalKopecks/100),item.name,new Intl.NumberFormat('ru-RU',{minimumFractionDigits:2,maximumFractionDigits:2}).format(item.priceKopecks/100),item.quantity||'',item.rawUnit||''])));const csv='\uFEFF'+rows.map(row=>row.map(q).join(';')).join('\r\n');const blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='lga-receipt-history.csv';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);status.textContent='CSV экспортирован ('+rows.length+' строк включая заголовок).';}catch(error){status.textContent='Не удалось экспортировать историю.';void globalThis.LgaDiagnostics?.error('RECEIPT_EXPORT_FAILED','Ошибка экспорта истории покупок',error);}};
  const importFromLenta=async()=>{
    const button=shadow.querySelector('#import-api');
    button.disabled=true;
    try {
      const formatDate=date=>date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
      const now=new Date(), endDate=formatDate(now);
      const start=new Date(now); start.setFullYear(start.getFullYear()-1);
      const startDate=formatDate(start);
      const allOrders=[];
      const limit=8, maxOrders=500;
      status.textContent='Запрашиваю список покупок за последний год…';
      for(let offset=0;offset<maxOrders;offset+=limit){
        const url=new URL('/api-gateway/v1/purchases',location.origin);
        url.search=new URLSearchParams({startDate,endDate,operationType:'all',limit:String(limit),offset:String(offset)}).toString();
        const response=await fetch(url.toString(),{credentials:'include',headers:{Accept:'application/json'}});
        if(!response.ok) throw new Error('Lenta API purchases: HTTP '+response.status);
        const data=await response.json();
        const page=Array.isArray(data?.OrderList)?data.OrderList:[];
        allOrders.push(...page);
        if(page.length<limit||allOrders.length>=maxOrders) break;
      }
      if(!allOrders.length){status.textContent='Сайт Ленты вернул пустую историю за выбранный период.';return;}
      status.textContent='Найдено покупок: '+allOrders.length+'. Загружаю подробности…';
      const detailed=[], workers=3;
      let cursor=0, failed=0;
      const worker=async()=>{
        while(cursor<allOrders.length){
          const order=allOrders[cursor++];
          if(!order?.Id) continue;
          try{
            const detailUrl=new URL('/api-gateway/v1/purchases/details',location.origin);
            detailUrl.search=new URLSearchParams({id:String(order.Id)}).toString();
            const res=await fetch(detailUrl.toString(),{credentials:'include',headers:{Accept:'application/json'}});
            if(!res.ok){failed++;continue;}
            const payload=await res.json();
            const normalized=core.extractLentaPurchases(payload,detailUrl.pathname);
            if(normalized.length) detailed.push(...normalized);
          }catch{failed++;}
          if(cursor%10===0||cursor>=allOrders.length) status.textContent='Загружено подробностей: '+cursor+' из '+allOrders.length+' · найдено чеков: '+detailed.length;
        }
      };
      await Promise.all(Array.from({length:Math.min(workers,allOrders.length)},worker));
      const data=await chrome.storage.local.get('lgaReceiptCandidates');
      const existing=Array.isArray(data.lgaReceiptCandidates)?data.lgaReceiptCandidates:[];
      const map=new Map(existing.map(r=>[r.id,r]));
      detailed.forEach(r=>map.set(r.id,r));
      staged=[...map.values()].slice(-100);
      await chrome.storage.local.set({lgaReceiptCandidates:staged});
      status.textContent='История Ленты загружена: '+detailed.length+' чеков из '+allOrders.length+' покупок. Ошибок запросов: '+failed+'. Проверьте найденные чеки и нажмите «Сохранить найденное».';
      render(staged);
      void globalThis.LgaDiagnostics?.log('info','RECEIPT_API_IMPORT_COMPLETE','История покупок получена через API Ленты',{orders:allOrders.length,receipts:detailed.length,failed});
    }catch(error){
      const message=String(error?.message||error);
      status.textContent=message.includes('HTTP 401')||message.includes('HTTP 403')?'Сессия Ленты недействительна или доступ запрещён. Перезайдите на lenta.com и попробуйте снова.':'Не удалось загрузить историю. '+message.slice(0,180);
      void globalThis.LgaDiagnostics?.error('RECEIPT_API_IMPORT_FAILED','Не удалось получить историю покупок через API Ленты',error);
    }finally{button.disabled=false;}
  };
  const scan=async()=>{const fromPage=core.scanDomText(document.body.innerText,location.href);try{const data=await chrome.storage.local.get('lgaReceiptCandidates'),existing=Array.isArray(data.lgaReceiptCandidates)?data.lgaReceiptCandidates:[],map=new Map(existing.map(r=>[r.id,r]));fromPage.forEach(r=>map.set(r.id,r));staged=[...map.values()].slice(-100);await chrome.storage.local.set({lgaReceiptCandidates:staged});status.textContent='На странице найдено '+fromPage.length+' чекоподобных блоков. Данные сетевой сессии могут появиться автоматически при открытии истории покупок. Всего кандидатов для проверки: '+staged.length+'.';render(staged);void globalThis.LgaDiagnostics?.log('info','RECEIPT_PAGE_SCAN_COMPLETE','Проверена видимая страница истории покупок',{found:fromPage.length});}catch(error){status.textContent='Сканирование завершилось ошибкой. Откройте диагностику.';void globalThis.LgaDiagnostics?.error('RECEIPT_PAGE_SCAN_FAILED','Не удалось разобрать страницу истории',error);}};
  const save=async()=>{if(!staged.length){status.textContent='Нечего сохранять. Сначала выполните сканирование страницы истории.';return;}try{const data=await chrome.storage.local.get('lgaReceiptHistory'),old=Array.isArray(data.lgaReceiptHistory)?data.lgaReceiptHistory:[],map=new Map(old.map(r=>[r.id,r]));staged.forEach(r=>map.set(r.id,r));const saved=[...map.values()].slice(-500);await chrome.storage.local.set({lgaReceiptHistory:saved});status.textContent='Сохранено локально: '+saved.length+' уникальных чеков. Повторный импорт не создаёт дубликаты.';void globalThis.LgaDiagnostics?.log('info','RECEIPT_HISTORY_IMPORTED','Пользователь подтвердил сохранение локальных чеков',{count:saved.length});}catch(error){status.textContent='Не удалось сохранить историю покупок.';void globalThis.LgaDiagnostics?.error('RECEIPT_HISTORY_IMPORT_FAILED','Ошибка сохранения истории покупок',error);}};
  shadow.querySelector('.launcher').addEventListener('click',()=>{panel.classList.toggle('open');if(panel.classList.contains('open'))void load();});
  shadow.querySelector('.close').addEventListener('click',()=>panel.classList.remove('open'));
  shadow.querySelector('#import-api').addEventListener('click',()=>void importFromLenta());
  shadow.querySelector('#scan').addEventListener('click',()=>void scan());
  shadow.querySelector('#save').addEventListener('click',()=>void save());
  shadow.querySelector('#saved').addEventListener('click',()=>void showSaved());
  shadow.querySelector('#export').addEventListener('click',()=>void exportCsv());
  shadow.querySelector('#refresh').addEventListener('click',()=>void load());
  document.documentElement.append(host);
  void globalThis.LgaDiagnostics?.log('info','RECEIPT_UI_READY','Панель локального импорта истории покупок установлена');
})();