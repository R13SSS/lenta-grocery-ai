/**
 * Conservative Russian ingredient canonicalization.
 * Known aliases/inflections map to stable keys; unknown names are only cleaned.
 */
const clean = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').replace(/\s+/g, ' ').trim();

const ALIASES: Record<string, string> = {
  'картошка':'картофель', 'картошки':'картофель', 'картофеля':'картофель', 'картофелю':'картофель', 'картофелем':'картофель',
  'лук':'лук репчат', 'лука':'лук репчат', 'луку':'лук репчат', 'луком':'лук репчат', 'репчатый лук':'лук репчат', 'лука репчатого':'лук репчат',
  'чеснок':'чеснок', 'чеснока':'чеснок', 'чесноку':'чеснок', 'чесноком':'чеснок',
  'вода':'вода', 'воды':'вода', 'воде':'вода', 'водой':'вода', 'вод':'вода',
  'помидор':'томат', 'помидоры':'томат', 'помидора':'томат', 'помидоров':'томат', 'томаты':'томат', 'томата':'томат', 'томат':'томат',
  'морковь':'морковь', 'моркови':'морковь', 'морковью':'морковь', 'морковка':'морковь', 'морковки':'морковь',
  'огурец':'огурец', 'огурцы':'огурец', 'огурца':'огурец', 'огурцов':'огурец',
  'яйцо':'яйцо', 'яйца':'яйцо', 'яиц':'яйцо',
  'молоко':'молоко', 'молока':'молоко', 'молоком':'молоко',
  'сметана':'сметана', 'сметаны':'сметана',
  'сыр':'сыр', 'сыра':'сыр', 'сыром':'сыр',
  'рис':'рис', 'риса':'рис', 'рисом':'рис',
  'гречка':'гречка', 'гречки':'гречка', 'гречу':'гречка',
  'макароны':'макароны', 'макарон':'макароны', 'макаронами':'макароны',
  'масло растительное':'масло растительное', 'растительное масло':'масло растительное',
  'масло подсолнечное':'масло растительное', 'подсолнечное масло':'масло растительное',
  'масло сливочное':'масло сливочное', 'сливочное масло':'масло сливочное',
  'мука':'мука', 'муки':'мука',
  'сахар':'сахар', 'сахара':'сахар',
  'соль':'соль', 'соли':'соль',
  'перец':'перец', 'перца':'перец',
  'курица':'курица', 'курицы':'курица', 'куриное мясо':'курица', 'куриный':'курица',
  'фарш':'фарш', 'фарша':'фарш',
  'свинина':'свинина', 'свинины':'свинина',
  'говядина':'говядина', 'говядины':'говядина',
  'лимон':'лимон', 'лимона':'лимон', 'лимоны':'лимон',
  'зелень':'зелень', 'зелени':'зелень',
  'укроп':'укроп', 'укропа':'укроп',
  'петрушка':'петрушка', 'петрушки':'петрушка',
  'перец болгарский':'перец сладкий', 'болгарский перец':'перец сладкий', 'перца болгарского':'перец сладкий', 'перец сладкий':'перец сладкий',
  'капуста':'капуста', 'капусты':'капуста',
  'грибы':'грибы', 'грибов':'грибы', 'шампиньоны':'шампиньоны', 'шампиньона':'шампиньоны', 'шампиньонов':'шампиньоны',
};
export function canonicalizeIngredientName(name: string): string {
  const normalized = clean(name);
  return ALIASES[normalized] ?? normalized;
}

export interface IngredientDuplicateGroup {
  canonicalName: string;
  indexes: number[];
  mergeSafe: boolean;
  totalQuantity: number | null;
}

/**
 * Identify duplicates without changing recipe content.
 * Quantities aggregate only when every item is parsed and units match.
 */
export function findIngredientDuplicates(items: Array<{ name: string; quantity: number | null; unit: string | null; status: string }>): IngredientDuplicateGroup[] {
  const grouped = new Map<string, number[]>();
  items.forEach((item, index) => {
    const key = canonicalizeIngredientName(item.name);
    const indexes = grouped.get(key) ?? [];
    indexes.push(index);
    grouped.set(key, indexes);
  });
  return [...grouped.entries()].filter(([, indexes]) => indexes.length > 1).map(([canonicalName, indexes]) => {
    const selected = indexes.map(i => items[i]!);
    const mergeSafe = selected.every(x => x.status === 'parsed' && x.quantity !== null && x.unit !== null)
      && selected.every(x => x.unit === selected[0]!.unit);
    return {
      canonicalName,
      indexes,
      mergeSafe,
      totalQuantity: mergeSafe ? selected.reduce((sum, x) => sum + x.quantity!, 0) : null,
    };
  });
}
