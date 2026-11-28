/**
 * Curated catalog of well-known home dishes. The AI no longer invents dishes: the app picks real,
 * classic dishes from this list (deterministically, around current promotions and away from recent
 * and disliked ones) and the model only writes the traditional recipe for each named dish.
 * `keys` are word stems used to match current promotions; `airfryer` marks dishes that are normally
 * cooked in an air fryer / oven (so the model never "makes soup in an air fryer").
 */

export type DishKind = 'soup' | 'main' | 'salad' | 'breakfast' | 'side';

export interface Dish {
  name: string;
  kind: DishKind;
  keys: string[];
  airfryer?: boolean;
}

export const DISHES: Dish[] = [
  // Soups — always on the stove
  { name: 'Борщ с говядиной', kind: 'soup', keys: ['говяд', 'свекл', 'капуст'] },
  { name: 'Щи из свежей капусты', kind: 'soup', keys: ['капуст', 'говяд', 'свин'] },
  { name: 'Куриный суп с домашней лапшой', kind: 'soup', keys: ['кур', 'лапш'] },
  { name: 'Гороховый суп с копчёностями', kind: 'soup', keys: ['горох', 'копч', 'ребр'] },
  { name: 'Солянка сборная мясная', kind: 'soup', keys: ['колбас', 'ветчин', 'огур', 'олив'] },
  { name: 'Уха из форели', kind: 'soup', keys: ['форел', 'рыб'] },
  { name: 'Рассольник с перловкой', kind: 'soup', keys: ['перлов', 'огур', 'говяд'] },
  { name: 'Суп-пюре из тыквы', kind: 'soup', keys: ['тыкв', 'сливк'] },
  { name: 'Грибной суп с шампиньонами', kind: 'soup', keys: ['шампин', 'гриб'] },
  { name: 'Суп с фрикадельками', kind: 'soup', keys: ['фарш'] },
  { name: 'Сырный суп с курицей', kind: 'soup', keys: ['сыр', 'кур'] },
  { name: 'Харчо', kind: 'soup', keys: ['говяд', 'рис'] },
  { name: 'Суп-пюре из брокколи', kind: 'soup', keys: ['брокколи', 'сливк'] },
  { name: 'Окрошка на кефире', kind: 'soup', keys: ['кефир', 'колбас', 'огур'] },
  { name: 'Суп из красной чечевицы', kind: 'soup', keys: ['чечевиц'] },
  // Mains
  { name: 'Котлеты по-домашнему с картофельным пюре', kind: 'main', keys: ['фарш', 'картоф'] },
  { name: 'Макароны по-флотски', kind: 'main', keys: ['фарш', 'макарон'] },
  { name: 'Тефтели в томатном соусе', kind: 'main', keys: ['фарш', 'рис', 'томат'] },
  { name: 'Голубцы', kind: 'main', keys: ['фарш', 'капуст', 'рис'] },
  { name: 'Перцы, фаршированные мясом и рисом', kind: 'main', keys: ['перец', 'фарш', 'рис'] },
  { name: 'Плов с курицей', kind: 'main', keys: ['кур', 'рис', 'морков'] },
  { name: 'Плов со свининой', kind: 'main', keys: ['свин', 'шея', 'рис'] },
  { name: 'Гуляш из говядины', kind: 'main', keys: ['говяд'] },
  { name: 'Бефстроганов с гречкой', kind: 'main', keys: ['говяд', 'гречк', 'сметан'] },
  { name: 'Гречка по-купечески', kind: 'main', keys: ['гречк', 'свин', 'фарш'] },
  { name: 'Свинина, запечённая с картофелем', kind: 'main', keys: ['свин', 'шея', 'картоф'], airfryer: true },
  { name: 'Курица, запечённая с картофелем', kind: 'main', keys: ['кур', 'бедр', 'картоф'], airfryer: true },
  { name: 'Куриные бёдра в духовке с овощами', kind: 'main', keys: ['бедр', 'кур'], airfryer: true },
  { name: 'Куриные крылышки в медово-соевом соусе', kind: 'main', keys: ['крыл'], airfryer: true },
  { name: 'Куриное филе в сливочном соусе', kind: 'main', keys: ['филе', 'кур', 'сливк'] },
  { name: 'Мясо по-французски', kind: 'main', keys: ['свин', 'сыр', 'картоф'], airfryer: true },
  { name: 'Жаркое по-домашнему', kind: 'main', keys: ['свин', 'говяд', 'картоф'] },
  { name: 'Рагу из овощей с курицей', kind: 'main', keys: ['кабач', 'кур', 'баклаж'] },
  { name: 'Паста карбонара', kind: 'main', keys: ['спагет', 'бекон', 'сливк'] },
  { name: 'Паста болоньезе', kind: 'main', keys: ['фарш', 'спагет', 'томат'] },
  { name: 'Лазанья с мясным соусом', kind: 'main', keys: ['фарш', 'лазань', 'сыр'] },
  { name: 'Запечённая форель с лимоном', kind: 'main', keys: ['форел', 'рыб'], airfryer: true },
  { name: 'Минтай, тушённый с морковью и луком', kind: 'main', keys: ['минта', 'рыб'] },
  { name: 'Рыбные котлеты', kind: 'main', keys: ['рыб', 'треск', 'минта'] },
  { name: 'Скумбрия, запечённая в духовке', kind: 'main', keys: ['скумбр'], airfryer: true },
  { name: 'Свиные отбивные в кляре', kind: 'main', keys: ['свин', 'карбонад', 'корей'] },
  { name: 'Шашлык из свиной шеи в духовке', kind: 'main', keys: ['шея', 'свин'], airfryer: true },
  { name: 'Тушёная капуста с сосисками', kind: 'main', keys: ['капуст', 'сосиск'] },
  { name: 'Ленивые голубцы', kind: 'main', keys: ['фарш', 'капуст', 'рис'] },
  { name: 'Курица терияки с рисом', kind: 'main', keys: ['кур', 'рис'] },
  { name: 'Чахохбили из курицы', kind: 'main', keys: ['кур', 'томат'] },
  { name: 'Хачапури по-аджарски', kind: 'main', keys: ['сыр', 'яйц'], airfryer: true },
  { name: 'Пельмени домашние', kind: 'main', keys: ['фарш', 'мук'] },
  { name: 'Фаршированные шампиньоны', kind: 'main', keys: ['шампин', 'сыр'], airfryer: true },
  { name: 'Зразы картофельные с мясом', kind: 'main', keys: ['картоф', 'фарш'] },
  // Salads
  { name: 'Салат «Цезарь» с курицей', kind: 'salad', keys: ['кур', 'салат', 'пармезан'] },
  { name: 'Салат «Оливье»', kind: 'salad', keys: ['колбас', 'горош', 'картоф'] },
  { name: 'Винегрет', kind: 'salad', keys: ['свекл', 'огур', 'капуст'] },
  { name: 'Греческий салат', kind: 'salad', keys: ['фет', 'брынз', 'огур', 'томат'] },
  { name: 'Сельдь под шубой', kind: 'salad', keys: ['сельд', 'свекл'] },
  { name: 'Салат «Мимоза»', kind: 'salad', keys: ['консерв', 'сайр', 'горбуш'] },
  { name: 'Крабовый салат', kind: 'salad', keys: ['краб', 'кукуруз'] },
  { name: 'Салат из свежих овощей со сметаной', kind: 'salad', keys: ['огур', 'томат', 'сметан'] },
  { name: 'Салат из свёклы с чесноком и сыром', kind: 'salad', keys: ['свекл', 'сыр'] },
  { name: 'Салат с тунцом и яйцом', kind: 'salad', keys: ['тунец', 'яйц'] },
  { name: 'Салат «Капрезе»', kind: 'salad', keys: ['моцарел', 'томат'] },
  // Breakfasts
  { name: 'Сырники со сметаной', kind: 'breakfast', keys: ['творог', 'сметан'], airfryer: true },
  { name: 'Омлет с помидорами и сыром', kind: 'breakfast', keys: ['яйц', 'сыр', 'томат'] },
  { name: 'Овсяная каша с яблоком и корицей', kind: 'breakfast', keys: ['овсян', 'яблок'] },
  { name: 'Блины на молоке', kind: 'breakfast', keys: ['молок', 'мук', 'яйц'] },
  { name: 'Оладьи на кефире', kind: 'breakfast', keys: ['кефир', 'мук'] },
  { name: 'Творожная запеканка', kind: 'breakfast', keys: ['творог'], airfryer: true },
  { name: 'Шакшука', kind: 'breakfast', keys: ['яйц', 'томат', 'перец'] },
  { name: 'Рисовая каша на молоке', kind: 'breakfast', keys: ['рис', 'молок'] },
  { name: 'Гренки с яйцом и сыром', kind: 'breakfast', keys: ['хлеб', 'батон', 'яйц'] },
  { name: 'Яичница с беконом и помидорами', kind: 'breakfast', keys: ['бекон', 'яйц'] },
  // Sides
  { name: 'Картофель по-деревенски', kind: 'side', keys: ['картоф'], airfryer: true },
  { name: 'Драники', kind: 'side', keys: ['картоф'] },
  { name: 'Овощи, запечённые в духовке', kind: 'side', keys: ['кабач', 'перец', 'баклаж'], airfryer: true },
  { name: 'Гречка с грибами и луком', kind: 'side', keys: ['гречк', 'шампин', 'гриб'] },
  { name: 'Брокколи с чесноком', kind: 'side', keys: ['брокколи'] },
];

const norm = (s: string) => s.toLowerCase().replace(/ё/g, 'е').replace(/[«»"]/g, '');

/**
 * "Same dish": the title contains the dish's head word (Плов, Котлеты, Салат…) and, when the name has more
 * significant words, at least one of them too («Плов со свининой» ≠ «Курица со сливками»).
 */
export function sameDish(dishName: string, title: string): boolean {
  const t = norm(title);
  const has = (w: string) => t.includes(w.slice(0, Math.max(4, w.length - 2)));
  const ws = norm(dishName)
    .split(/[^a-zа-я]+/)
    .filter((w) => w.length >= 4);
  if (ws.length === 0) return false;
  const [head, ...rest] = ws;
  return has(head!) && (rest.length === 0 || rest.some(has));
}

export interface PickInput {
  /** Titles of recent recipes (any status) — never repeated. */
  recent: string[];
  /** Titles the user disliked — never offered again. */
  disliked: string[];
  /** Titles of recipes the user liked; used as a lightweight taste signal. */
  liked?: string[];
  /** Short names of products on promotion now. */
  promos: string[];
  /** Random source in [0, 1) (injected for tests). */
  random: () => number;
}

const TASTE_STOP = new Set(['из', 'для', 'под', 'при', 'или', 'это', 'домаш', 'по', 'с', 'со', 'на', 'в', 'и', 'к']);
const tasteTokens = (s: string) => norm(s).split(/[^a-zа-я0-9]+/).filter((w) => w.length >= 4 && !TASTE_STOP.has(w));
function tasteScore(d: Dish, liked: string[]): number {
  const tokens = new Set(tasteTokens(d.name));
  for (const key of d.keys) tokens.add(norm(key));
  let score = 0;
  for (const title of liked) {
    const overlap = tasteTokens(title).filter((w) => tokens.has(w)).length;
    score = Math.max(score, Math.min(3, overlap));
  }
  return score;
}

/**
 * Three dishes per batch: promotion relevance and known likes influence scoring;
 * randomness is only used to break ties. Recent and disliked dishes are excluded.
 */
export function pickDishes(input: PickInput, count = 3): Dish[] {
  const blocked = [...input.recent, ...input.disliked];
  const available = DISHES.filter((d) => !blocked.some((t) => sameDish(d.name, t) && norm(t).startsWith(norm(d.name).slice(0, 6))));
  const promoText = norm(input.promos.join(' '));
  const onPromo = (d: Dish) => d.keys.some((k) => promoText.includes(k));
  const pickBest = (pool: Dish[], promoPriority = false): Dish | null => {
    if (!pool.length) return null;
    const scores = pool.map((d) => tasteScore(d, input.liked ?? []) + (promoPriority && onPromo(d) ? 4 : 0));
    const max = Math.max(...scores);
    const top = pool.filter((_, i) => scores[i] === max);
    return top[Math.min(top.length - 1, Math.floor(input.random() * top.length))]!;
  };
  const taken: Dish[] = [];
  const free = (d: Dish) => !taken.includes(d);
  const slots: ((d: Dish) => boolean)[] = [
    (d) => d.kind === 'main',
    (d) => d.kind === 'soup' || d.kind === 'salad',
    (d) => d.kind === 'breakfast' || d.kind === 'side' || d.kind === 'main',
  ];
  for (let i = 0; i < count; i++) {
    const slot = slots[i % slots.length]!;
    const pool = available.filter((d) => slot(d) && free(d));
    const d = pickBest(pool, i === 0) ?? pickBest(available.filter(free));
    if (d) taken.push(d);
  }
  return taken;
}
