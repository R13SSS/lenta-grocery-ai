(() => {
  if (globalThis.LgaReceiptCore) return;
  const RECEIPT_KEYS = /receipt|check|purchase|order|history|transaction|чек|покупк|заказ/i;
  const ITEM_ARRAY_KEYS = /items|products|positions|goods|lines|cart|basket|товар|позици/i;
  const NAME_KEYS = ['name','title','productName','itemName','description','product','goodsName','наименование','название'];
  const PRICE_KEYS = ['price','totalPrice','amount','sum','cost','finalPrice','discountedPrice','цена','стоимость','сумма'];
  const DATE_KEYS = ['date','createdAt','purchaseDate','orderDate','receiptDate','datetime','дата'];
  const TOTAL_KEYS = ['total','totalAmount','grandTotal','finalAmount','sum','receiptTotal','итого','totalPrice'];
  const QUANTITY_KEYS = ['quantity','qty','count','amount','weight','volume','количество','вес'];
  const normalizeKey = (key) => String(key).toLowerCase().replace(/[^a-zа-яё]/gi, '');
  const getField = (obj, keys) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return undefined;
    const entries = Object.entries(obj);
    for (const key of keys) {
      const match = entries.find(([k]) => normalizeKey(k) === normalizeKey(key));
      if (match) return match[1];
    }
    return undefined;
  };
  function parseMoney(value, keyHint = '') {
    if (typeof value === 'number' && Number.isFinite(value)) {
      if (/kopeck|minor|cent|коп/i.test(keyHint)) return Math.floor(value + 0.5);
      return Math.floor(value * 100 + 0.5);
    }
    if (typeof value === 'string') {
      const cleaned = value.replace(/[^\d,.-]/g, '').replace(',', '.');
      const amount = Number(cleaned);
      if (Number.isFinite(amount)) return Math.floor(amount * 100 + 0.5);
    }
    if (value && typeof value === 'object') {
      const amount = getField(value, ['value','amount','price']);
      const unit = getField(value, ['unit','currency','code']);
      if (amount !== undefined) return parseMoney(amount, String(unit || keyHint));
    }
    return null;
  }
  function parseDate(value) {
    if (typeof value === 'string' || typeof value === 'number') {
      if (typeof value === 'string') {
        const local = value.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
        if (local) {
          const [,d,m,y,h='0',min='0',sec='0']=local;
          const date=new Date(Number(y),Number(m)-1,Number(d),Number(h),Number(min),Number(sec));
          if (!Number.isNaN(date.getTime())) return date.toISOString();
        }
      }
      const parsed = new Date(value);
      if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
    }
    return null;
  }
  function normalizeItem(item) {
    if (!item || typeof item !== 'object') return null;
    const name = getField(item, NAME_KEYS);
    const priceRaw = getField(item, PRICE_KEYS);
    if (typeof name !== 'string' || name.trim().length < 2 || priceRaw === undefined) return null;
    const priceKopecks = parseMoney(priceRaw, 'price');
    if (priceKopecks === null || priceKopecks < 0 || priceKopecks > 100000000) return null;
    const quantity = getField(item, QUANTITY_KEYS);
    const unitPriceRaw = getField(item, ['unitPrice','pricePerUnit','ценаЗаЕдиницу']);
    return {
      name: name.trim().slice(0, 180),
      priceKopecks,
      unitPriceKopecks: unitPriceRaw === undefined ? null : parseMoney(unitPriceRaw, 'unitPrice'),
      quantity: typeof quantity === 'number' || typeof quantity === 'string' ? String(quantity).slice(0, 40) : null,
      rawUnit: typeof getField(item, ['unit','measure','uom','единица']) === 'string' ? String(getField(item, ['unit','measure','uom','единица'])).slice(0,20) : null
    };
  }
  function safeSourceUrl(value) { try { const u=new URL(String(value||'')); return (u.origin+u.pathname).slice(0,240); } catch { return ''; } }
  function hash(text) {
    let h = 2166136261;
    for (let i=0;i<text.length;i++) { h ^= text.charCodeAt(i); h = Math.imul(h,16777619); }
    return (h>>>0).toString(16);
  }
  function extractFromJson(payload, sourceUrl = '') {
    const found = [], seen = new Set();
    let visited = 0;
    const walk = (node, path = '') => {
      if (!node || typeof node !== 'object' || visited++ > 12000) return;
      if (Array.isArray(node)) {
        node.slice(0,1000).forEach((value)=>walk(value, path));
        return;
      }
      const rawItems = Object.entries(node).find(([key,value])=>ITEM_ARRAY_KEYS.test(key)&&Array.isArray(value));
      if (rawItems) {
        const normalized = rawItems[1].map(normalizeItem).filter(Boolean);
        if (normalized.length >= 2) {
          const receipt = buildReceipt(node, normalized, sourceUrl, rawItems[0]);
          if (receipt && !seen.has(receipt.id)) { seen.add(receipt.id); found.push(receipt); }
        }
      }
      Object.entries(node).slice(0,500).forEach(([key,value])=>walk(value, key));
    };
    walk(payload);
    return found.slice(0,30);
  }
  function buildReceipt(container, items, sourceUrl, arrayKey) {
    const dateRaw = getField(container, DATE_KEYS);
    const totalRaw = getField(container, TOTAL_KEYS);
    const totalKopecks = totalRaw === undefined ? null : parseMoney(totalRaw, 'total');
    const date = parseDate(dateRaw);
    const signature = [date || '', totalKopecks ?? '', items.map(i=>i.name+':'+i.priceKopecks).join('|')].join('~');
    if (!date && totalKopecks === null) return null;
    return { id:'receipt-'+hash(signature), date, totalKopecks, items, source: 'session-json', sourcePath:String(arrayKey||'').slice(0,80), sourceUrl:safeSourceUrl(sourceUrl), importedAt:new Date().toISOString() };
  }
  function scanDomText(text, url = '') {
    const lines=String(text||'').split(/\n+/).map(s=>s.trim()).filter(Boolean).slice(0,10000);
    const receiptWords=lines.some(line=>RECEIPT_KEYS.test(line));
    const moneyLine=/^(.*?)(?:\s{1,}|\s*[x×]\s*)(\d[\d\s]*[,.]\d{2})\s*(?:₽|руб\.?|р\.?\s*)?$/i;
    const items=[];
    for (const line of lines) {
      // JavaScript's \\b treats Cyrillic letters as non-word characters.
      if (/^(?:итого|сумма|оплачено|к оплате|возврат|скидка|баллы)(?:\\s|:|$)/i.test(line)) continue;
      const match=line.match(moneyLine);
      if (!match) continue;
      const name=match[1].replace(/\s*[x×]\s*[\d.,]+\s*(?:кг|г|шт|л|мл)?\s*$/i,'').trim();
      const price=parseMoney(match[2]);
      if (name.length>=2 && name.length<=180 && price!==null && price>=0 && price<100000000) items.push({name,priceKopecks:price,unitPriceKopecks:null,quantity:null,rawUnit:null});
    }
    if (!receiptWords || items.length < 2) return [];
    const dateMatch=lines.join(' ').match(/(?:\d{2}[./-]\d{2}[./-]\d{4}|\d{4}-\d{2}-\d{2})/);
    const date=dateMatch?parseDate(dateMatch[0].replace(/[.]/g,'-')):null;
    const totalMatch=lines.join(' ').match(/(?:итого|сумма|оплачено)\s*[: ]\s*(\d[\d\s]*[,.]\d{2})\s*(?:₽|руб\.?|р\.?\s*)?/i);
    const totalKopecks=totalMatch?parseMoney(totalMatch[1]):null;
    const signature=[date||'',totalKopecks??'',items.map(i=>i.name+':'+i.priceKopecks).join('|')].join('~');
    return [{id:'receipt-'+hash(signature),date,totalKopecks,items,source:'page-text',sourcePath:'visible-text',sourceUrl:safeSourceUrl(url),importedAt:new Date().toISOString()}];
  }
  function extractLentaPurchases(payload, sourceUrl = '') {
    const orders = Array.isArray(payload?.OrderList) ? payload.OrderList : [];
    return orders.map(order => {
      if (!order || typeof order !== 'object') return null;
      const rawItems = Array.isArray(order.OrderItemList) ? order.OrderItemList : [];
      const items = rawItems.map(item => {
        if (!item || typeof item.Name !== 'string') return null;
        // PositionValue is the authoritative paid line total (Price × rounded Quantity
        // is not reliable for weighed products). Price is the unit price.
        const paidLineTotal = parseMoney(item.PositionValue, 'price');
        const unitPrice = parseMoney(item.Price, 'unitPrice');
        const quantity = item.Quantity;
        return {
          name: item.Name.trim().slice(0, 180),
          catalogProductId: item.Id == null ? null : String(item.Id).slice(0, 80),
          priceKopecks: paidLineTotal,
          unitPriceKopecks: unitPrice,
          quantity: quantity == null ? null : String(quantity).slice(0, 40),
          rawUnit: null
        };
      }).filter(item => item && item.name.length >= 2 && item.priceKopecks !== null && item.priceKopecks >= 0);
      if (!items.length) return null;
      const date = parseDate(order.DeliveryDateTime || order.DeliveryDate);
      const total = parseMoney(order.PaySum ?? order.TotalPrice, 'total');
      const sourceId = String(order.Id || order.PavilionOrderId || '');
      if (!sourceId && !date && total === null) return null;
      const signature = sourceId || [date || '', total ?? '', items.map(i => i.name + ':' + i.priceKopecks).join('|')].join('~');
      return { id: 'lenta-order-' + hash(signature), date, totalKopecks: total, items, source: 'lenta-api', sourcePath: 'purchases/details', sourceUrl: safeSourceUrl(sourceUrl), importedAt: new Date().toISOString() };
    }).filter(Boolean).slice(0, 100);
  }
  function sanitizeCapturedPayload(payload) {
    try {
      const serialized=JSON.stringify(payload);
      if (!serialized || serialized.length>500000) return null;
      return JSON.parse(serialized);
    } catch { return null; }
  }
  globalThis.LgaReceiptCore=Object.freeze({extractFromJson,scanDomText,extractLentaPurchases,sanitizeCapturedPayload,parseMoney});
})();