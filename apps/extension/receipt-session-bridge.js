(() => {
  const marker = 'LGA_RECEIPT_SESSION_DATA';
  const CAPTURE_KEY = 'lgaReceiptCandidates';
  const MAX_RECORDS = 500;
  let writeQueue = Promise.resolve();
  const mergeAndSave = async (records) => {
    if (!Array.isArray(records) || !records.length) return;
    try {
      const current = await chrome.storage.local.get(CAPTURE_KEY);
      const old = Array.isArray(current[CAPTURE_KEY]) ? current[CAPTURE_KEY] : [];
      const map = new Map(old.map(item => [item.id, item]));
      records.forEach(record => {
        if (record && typeof record.id === 'string' && Array.isArray(record.items) && record.items.length >= (record.source === 'lenta-api' ? 1 : 2)) map.set(record.id, record);
      });
      const merged = [...map.values()].slice(-MAX_RECORDS);
      await chrome.storage.local.set({ [CAPTURE_KEY]: merged });
      await globalThis.LgaDiagnostics?.log('info','RECEIPT_SESSION_DATA_FOUND', 'Из данных сетевой сессии обнаружены чекоподобные записи', {newCount:records.length,total:merged.length});
    } catch (error) {
      await globalThis.LgaDiagnostics?.error('RECEIPT_CAPTURE_STORAGE_FAILED','Не удалось сохранить обнаруженные данные чеков локально',error);
    }
  };
  window.addEventListener('message', (event) => {
    if (event.source !== window || event.origin !== location.origin || !event.data || event.data.source !== marker) return;
    if (event.data.type === 'IMPORT_COMPLETE') {
      void writeQueue.then(() => window.postMessage({source:marker,type:'IMPORT_STORAGE_READY',message:'Импорт завершён. Кандидаты готовы к проверке.'},location.origin));
      return;
    }
    const url = typeof event.data.url === 'string' ? event.data.url : '';
    const data = globalThis.LgaReceiptCore?.sanitizeCapturedPayload(event.data.payload);
    if (!data) return;
    const direct = /\/api-gateway\/v1\/purchases\/details/i.test(url) ? globalThis.LgaReceiptCore?.extractLentaPurchases(data, url) : null;
    const records = direct?.length ? direct : (globalThis.LgaReceiptCore?.extractFromJson(data, url) || []);
    if (records.length) writeQueue = writeQueue.then(() => mergeAndSave(records));
  });
  void globalThis.LgaDiagnostics?.log('info','RECEIPT_BRIDGE_READY','Локальный сбор структурированных данных сессии включён (только запросы, похожие на чеки/покупки)');
})();