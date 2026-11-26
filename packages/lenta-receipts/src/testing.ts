/**
 * Test-only module (`@lga/lenta-receipts/testing`) — never imported by production code.
 *
 * Synthetic Lenta payloads that reproduce the shapes captured from the owner's account on
 * 2026-11-26 (docs/phase04/LENTA_PAYLOAD_SHAPES.md): same keys, value types and number formats
 * (int / 1 / 2 decimals, float artefacts in TotalPrice, "0"/"1" weight flags, empty image URLs,
 * night purchases whose DeliveryDate is the previous (UTC) day). All values are invented.
 */

export interface LineSpec {
  id: string;
  name: string;
  weighted?: boolean;
  quantity: number;
  price: number;
  positionValue: number;
  image?: string;
}

export interface ReceiptSpec {
  id: string;
  dateTime: string;
  date: string;
  store?: string;
  address?: string;
  storeType?: 'hypermarket' | 'supermarket';
  marketType?: 'HM' | 'SM';
  paySum: number;
  saving?: number;
  totalPrice?: number;
  applied?: number;
  points?: number;
  lines: LineSpec[];
}

export function listItem(s: ReceiptSpec): Record<string, unknown> {
  return {
    DeliveryAddress: s.address ?? 'Санкт-Петербург, тестовый проспект, 1',
    DeliveryDate: s.date,
    DeliveryDateTime: s.dateTime,
    DeliveryStoreTitle: s.store ?? 'ГиперЛента',
    Id: s.id,
    Loyalty: { Applied: s.applied ?? 0, Points: s.points ?? 12.5 },
    MarketType: s.marketType ?? 'HM',
    PavilionOrderId: s.id,
    PaySum: s.paySum,
    Saving: s.saving ?? 0,
    SavingLenta: s.saving ?? 0,
    Stamps: { DebitedStamps: 0, ReceivedStamps: 0 },
    StoreType: s.storeType ?? 'hypermarket',
  };
}

export function details(s: ReceiptSpec): Record<string, unknown> {
  return {
    OrderList: [
      {
        AssemblyCost: 0,
        DeliveryAddress: s.address ?? 'Санкт-Петербург, тестовый проспект, 1',
        DeliveryDate: s.date,
        DeliveryDateTime: s.dateTime,
        DeliveryPrice: 0,
        DeliveryStoreTitle: s.store ?? 'ГиперЛента',
        GoodsCount: s.lines.length + 3, // observed: never equals the number of lines
        Loyalty: { Applied: s.applied ?? 0, Points: s.points ?? 12.5 },
        MarketType: s.marketType ?? 'HM',
        OrderItemList: s.lines.map((l) => ({
          FlagWeightGood: l.weighted ? '1' : '0',
          Id: l.id,
          ImageSmallUrl: l.image ?? '',
          IsInFavorite: false,
          Name: l.name,
          PositionValue: l.positionValue,
          Price: l.price,
          PriceWeight: l.price,
          Quantity: l.quantity,
        })),
        PaySum: s.paySum,
        Saving: s.saving ?? 0,
        SavingLenta: s.saving ?? 0,
        Stamps: { DebitedStamps: 0, ReceivedStamps: 0 },
        StoreType: s.storeType ?? 'hypermarket',
        TotalNds: 41.37,
        TotalPrice: s.totalPrice ?? s.paySum + (s.saving ?? 0),
      },
    ],
  };
}

/** Pieces only, amounts in int / 1 / 2 decimal formats. */
export const PIECES: ReceiptSpec = {
  id: '46/12/345/678',
  dateTime: '2026-11-25T21:12:34Z',
  date: '2026-11-25',
  paySum: 643.03,
  saving: 120.5,
  totalPrice: 763.52999, // float artefact as observed — must be ignored
  lines: [
    { id: '123456', name: 'Молоко 3,2% 930 мл', quantity: 2, price: 89.99, positionValue: 179.98 },
    { id: '98765', name: 'Хлеб пшеничный', quantity: 1, price: 54, positionValue: 54 },
    { id: '555001', name: 'Сыр полутвёрдый 200 г', quantity: 1, price: 409.05, positionValue: 409.05, image: 'https://cdn.example.test/img/1x1/small' },
  ],
};

/** Weighed items: Quantity rounded to 0.01 kg, PositionValue authoritative (≠ qty × price). */
export const WEIGHED: ReceiptSpec = {
  id: '1234/5/67/8',
  dateTime: '2026-11-21T20:36:00Z',
  date: '2026-11-21',
  store: 'СуперЛента',
  storeType: 'supermarket',
  marketType: 'SM',
  paySum: 268.4,
  lines: [
    // 0.53 kg × 199.99 = 105.99 but the scale weighed 0.5327 kg → 106.53
    { id: '400100', name: 'Бананы весовые', weighted: true, quantity: 0.53, price: 199.99, positionValue: 106.53 },
    { id: '400200', name: 'Яблоки весовые', weighted: true, quantity: 1, price: 161.87, positionValue: 161.87 },
  ],
};

/** 00:34 Moscow: DeliveryDate is the previous (UTC) day. Same product twice. Loyalty points applied. */
export const NIGHT: ReceiptSpec = {
  id: '46/12/346/9',
  dateTime: '2026-12-01T00:34:10Z',
  date: '2026-11-30',
  paySum: 199.8,
  applied: 50,
  points: 2.25,
  lines: [
    { id: '123456', name: 'Молоко 3,2% 930 мл', quantity: 1, price: 99.9, positionValue: 99.9 },
    { id: '123456', name: 'Молоко 3,2% 930 мл', quantity: 1, price: 99.9, positionValue: 99.9 },
  ],
};

export function clone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}
