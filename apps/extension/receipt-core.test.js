import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { describe, expect, it } from 'vitest';

const source = await readFile(new URL('./receipt-core.js', import.meta.url), 'utf8');
function loadCore() {
  const sandbox = { Date, URL, Math, Object, Array, String, Number, JSON, Set, Map, RegExp };
  runInNewContext(source, sandbox);
  return sandbox.LgaReceiptCore;
}

describe('local receipt extraction core', () => {
  it('extracts receipt records from structured session JSON without copying unrelated fields', () => {
    const core=loadCore();
    const data={profile:{phone:'private'},orders:[{receipt:{purchaseDate:'2026-11-29T14:00:00Z',totalAmount:525.50,items:[{name:'Молоко 2.5%',price:89.90,quantity:1},{name:'Хлеб',price:55.25,quantity:2},{name:'Яблоки',price:380.35,quantity:'1 кг'}]}}]};
    const receipts=core.extractFromJson(data,'https://www.lenta.com/api/order-history?access_token=secret');
    expect(receipts).toHaveLength(1);
    expect(receipts[0].items).toHaveLength(3);
    expect(receipts[0].totalKopecks).toBe(52550);
    expect(receipts[0].sourceUrl).not.toContain('secret');
    expect(receipts[0].items[0]).toMatchObject({name:'Молоко 2.5%',priceKopecks:8990,quantity:'1'});
  });

  it('recognizes localized dates and parses visible text with receipt cues', () => {
    const core=loadCore();
    const receipts=core.scanDomText('Чек от 29.11.2026\nМолоко 2.5% 89,90 ₽\nХлеб 55,25 ₽\nИтого 145,15 ₽','https://www.lenta.com/checks');
    expect(receipts).toHaveLength(1);
    expect(receipts[0].items).toHaveLength(2);
    expect(receipts[0].date).toContain('2026-11-29');
    expect(receipts[0].totalKopecks).toBe(14515);
  });

  it('normalizes the verified Lenta purchases/details schema into receipt records', () => {
    const core=loadCore();
    const records=core.extractLentaPurchases({OrderList:[{
      Id:'synthetic-order-id',
      DeliveryDateTime:'2026-11-29T14:00:00Z',
      PaySum:187.25,
      TotalPrice:187.25,
      OrderItemList:[
        {Id:12345,Name:'Synthetic milk',Price:60.25,PositionValue:120.5,Quantity:2,PriceWeight:0},
        {Id:67890,Name:'Synthetic bread',Price:200,PositionValue:66.75,Quantity:0.333,PriceWeight:1}
      ]
    }]},'https://lenta.com/api-gateway/v1/purchases/details');
    expect(records).toHaveLength(1);
    expect(records[0].source).toBe('lenta-api');
    expect(records[0].totalKopecks).toBe(18725);
    expect(records[0].items).toHaveLength(2);
    expect(records[0].items[1]).toMatchObject({catalogProductId:'67890',priceKopecks:6675,unitPriceKopecks:20000,quantity:'0.333'});
    expect(records[0].items[0]).toMatchObject({name:'Synthetic milk',catalogProductId:'12345',priceKopecks:12050,unitPriceKopecks:6025,quantity:'2'});
    expect(records[0].id).not.toContain('synthetic-order-id');
  });

  it('accepts a legitimate one-line Lenta receipt', () => {
    const core=loadCore();
    const records=core.extractLentaPurchases({OrderList:[{
      PavilionOrderId:'synthetic-single',
      DeliveryDateTime:'2026-11-30T12:00:00Z',
      PaySum:39.99,
      OrderItemList:[{Id:42,Name:'Synthetic item',Price:39.99,PositionValue:39.99,Quantity:1}]
    }]});
    expect(records).toHaveLength(1);
    expect(records[0].items).toHaveLength(1);
    expect(records[0].items[0].catalogProductId).toBe('42');
  });

  it('ignores arrays that do not look like product line items', () => {
    const core=loadCore();
    expect(core.extractFromJson({items:[{id:1,active:true},{id:2,active:false}]})).toEqual([]);
    expect(core.scanDomText('Каталог товаров\nМолоко 89,90 ₽\nХлеб 55,25 ₽')).toEqual([]);
  });

  it('does not save session URLs with query strings', () => {
    const core=loadCore();
    const records=core.extractFromJson({receipt:{purchaseDate:'2026-12-01T10:00:00Z',totalAmount:18,items:[{name:'Item A',price:12.3},{name:'Item B',price:5.7}]}},'https://lenta.com/api/receipt?session=secret');
    expect(records[0].sourceUrl).toBe('https://lenta.com/api/receipt');
  });
});