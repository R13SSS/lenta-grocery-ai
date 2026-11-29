/**
 * Recipe generation with a third-party model (Cloudflare Workers AI free allocation — never Claude).
 * The model only proposes recipe text and ingredient amounts. It never sees or produces prices:
 * costs are computed later from Lenta catalog prices (deterministic, catalog.ts).
 * Every model response is parsed and validated strictly; invalid recipes are dropped, not repaired.
 */

/**
 * Non-reasoning models with schema-constrained JSON (Workers AI "JSON Mode").
 * 2026-11-26 production check: gemma-4-26b and glm-4.7-flash (reasoning) returned no usable JSON
 * after ~80 s each, so they are not used.
 */
export const DEFAULT_AI_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const FALLBACK_AI_MODEL = '@cf/meta/llama-4-scout-17b-16e-instruct';
/** Restrict overrides to the two text models reviewed for the Free-plan path. */
const ALLOWED_AI_TEXT_MODELS = new Set([DEFAULT_AI_MODEL, FALLBACK_AI_MODEL]);
export function isAllowedAiTextModel(model: string): boolean {
  return ALLOWED_AI_TEXT_MODELS.has(model);
}
/** Models documented to support response_format json_schema. */
const JSON_MODE_MODELS = new Set(['@cf/meta/llama-3.3-70b-instruct-fp8-fast', '@cf/meta/llama-3.1-8b-instruct']);

export const UNITS = ['г', 'кг', 'мл', 'л', 'шт', 'ст.л.', 'ч.л.', 'по вкусу'] as const;
export type Unit = (typeof UNITS)[number];
export const DIFFICULTIES = ['легко', 'средне', 'сложно'] as const;
/** Quality floor: thin "3 products in a pan" answers are rejected, not shown. */
export const MIN_INGREDIENTS = 5;
export const MIN_STEPS = 3;

export interface RecipeIngredient {
  name: string;
  amount: number | null;
  unit: Unit;
  searchQuery: string;
  optional: boolean;
}

export interface GeneratedRecipe {
  title: string;
  summary: string;
  timeMinutes: number;
  servings: number;
  difficulty: (typeof DIFFICULTIES)[number];
  kcalPerServing: number | null;
  tags: string[];
  ingredients: RecipeIngredient[];
  steps: string[];
  /** English description of the plated dish for the image model (optional; never shown). */
  photoPrompt: string | null;
}

export interface RecipeContext {
  frequentProducts: string[];
  liked: string[];
  disliked: string[];
  avoidTitles: string[];
  foodNotes: string;
  servings: number;
  /** Products currently on a strong promotion at the user's Lenta store (names only — never prices). */
  promoProducts?: string[];
  /** Real dishes chosen by the app (dishes.ts); the model only writes their traditional recipes. */
  dishes?: { name: string; airfryer: boolean }[];
  count: number;
}

const AIRFRYER_RE = /аэрогрил|аэрофрит|air ?fryer/i;

/** Minimal shape of the Workers AI binding we rely on. */
export interface AiBinding {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null;
  const s = v.replace(/\s+/g, ' ').trim();
  return s.length > 0 && s.length <= max ? s : null;
};
const UNIT_ALIASES: Record<string, Unit> = {
  г: 'г', гр: 'г', грамм: 'г', граммов: 'г', кг: 'кг', мл: 'мл', л: 'л', литр: 'л', шт: 'шт', 'шт.': 'шт', штука: 'шт', штуки: 'шт',
  'ст.л.': 'ст.л.', 'ст. л.': 'ст.л.', 'ст.л': 'ст.л.', 'ч.л.': 'ч.л.', 'ч. л.': 'ч.л.', 'ч.л': 'ч.л.', 'по вкусу': 'по вкусу',
};

const reject = (why: string[] | undefined, code: string): null => {
  why?.push(code);
  return null;
};

export function validateRecipe(raw: unknown, why?: string[]): GeneratedRecipe | null {
  if (!isObj(raw)) return reject(why, `not_object`);
  const title = clean(raw['title'], 120);
  const summary = clean(raw['summary'], 300) ?? '';
  const time = raw['timeMinutes'];
  const servings = raw['servings'];
  const difficulty = typeof raw['difficulty'] === 'string' ? raw['difficulty'].trim().toLowerCase() : '';
  const kcal = raw['kcalPerServing'];
  if (!title || typeof time !== 'number' || !Number.isInteger(time) || time < 5 || time > 480) return reject(why, `title_or_time`);
  if (typeof servings !== 'number' || !Number.isInteger(servings) || servings < 1 || servings > 12) return reject(why, `servings`);
  if (!(DIFFICULTIES as readonly string[]).includes(difficulty)) return reject(why, `difficulty`);
  const tags = Array.isArray(raw['tags']) ? raw['tags'].map((t) => clean(t, 30)).filter((t): t is string => !!t).slice(0, 6) : [];

  const ingRaw = raw['ingredients'];
  if (!Array.isArray(ingRaw) || ingRaw.length < MIN_INGREDIENTS || ingRaw.length > 20) return reject(why, `ingredients_count`);
  const ingredients: RecipeIngredient[] = [];
  for (const i of ingRaw) {
    if (!isObj(i)) return reject(why, `ingredient_shape`);
    const name = clean(i['name'], 60);
    const unitRaw = typeof i['unit'] === 'string' ? i['unit'].trim().toLowerCase() : '';
    const unit = UNIT_ALIASES[unitRaw];
    const amount = i['amount'];
    if (!name || !unit) return reject(why, `ingredient_name_or_unit:${String(isObj(i) ? i['unit'] : '').slice(0, 12)}`);
    let amt: number | null = null;
    if (unit !== 'по вкусу') {
      if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0 || amount > 10_000) return reject(why, `ingredient_amount`);
      amt = Math.trunc(amount * 100) / 100;
    }
    ingredients.push({
      name,
      amount: amt,
      unit,
      searchQuery: clean(i['searchQuery'], 60) ?? name,
      optional: i['optional'] === true,
    });
  }
  const stepsRaw = raw['steps'];
  if (!Array.isArray(stepsRaw) || stepsRaw.length < MIN_STEPS || stepsRaw.length > 15) return reject(why, `steps_count`);
  // Strip "Шаг 2:" prefixes; reject placeholder steps ("Подготовьте ингредиенты") — a step must say what to do and how.
  const steps = stepsRaw.map((s) => clean(typeof s === 'string' ? s.replace(/^\s*шаг\s*\d+\s*[:.)-]\s*/i, '') : s, 400));
  if (steps.some((s) => !s || s.length < 15)) return reject(why, `step_too_short`);
  if ((steps as string[]).reduce((a, s) => a + s.length, 0) < (steps.length * 40)) return reject(why, `steps_too_vague`);

  return {
    title,
    summary,
    timeMinutes: time,
    servings,
    difficulty: difficulty as GeneratedRecipe['difficulty'],
    kcalPerServing: typeof kcal === 'number' && Number.isInteger(kcal) && kcal >= 10 && kcal <= 3000 ? kcal : null,
    tags,
    ingredients,
    steps: steps as string[],
    photoPrompt: clean(raw['photoPrompt'], 400),
  };
}

/** Extracts the first JSON object from a model reply (handles ```json fences and surrounding prose). */
export function extractJson(reply: unknown): unknown {
  if (isObj(reply)) return reply;
  if (typeof reply !== 'string') return null;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/.exec(reply);
  const text = fenced ? fenced[1]! : reply;
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  try {
    return JSON.parse(text.slice(start, end + 1)) as unknown;
  } catch {
    return null;
  }
}

/** Pulls the text/JSON payload out of the different Workers AI response shapes. */
export function replyOf(res: unknown): unknown {
  if (typeof res === 'string') return res;
  if (!isObj(res)) return null;
  if ('response' in res) return res['response'];
  const choices = res['choices'];
  if (Array.isArray(choices) && isObj(choices[0])) {
    const msg = choices[0]['message'];
    if (isObj(msg)) return msg['content'];
    return choices[0]['text'];
  }
  return null;
}

export function parseRecipes(res: unknown): { recipes: GeneratedRecipe[]; rejected: number; reasons: string[] } {
  const json = extractJson(replyOf(res));
  const list = isObj(json) && Array.isArray(json['recipes']) ? json['recipes'] : Array.isArray(json) ? json : [];
  const recipes: GeneratedRecipe[] = [];
  const reasons: string[] = [];
  let rejected = 0;
  for (const r of list) {
    const v = validateRecipe(r, reasons);
    if (v) recipes.push(v);
    else rejected++;
  }
  return { recipes, rejected, reasons };
}

export function buildPrompt(ctx: RecipeContext): { system: string; user: string } {
  const system =
    'Ты — кулинарный помощник для домашней кухни в России. Предлагаешь простые, реалистичные рецепты из продуктов, ' +
    'которые продаются в гипермаркете «Лента». Отвечаешь строго одним JSON-объектом без пояснений. ' +
    'Никогда не указывай цены, стоимость или магазины.';
  const hasAirfryer = AIRFRYER_RE.test(ctx.foodNotes);
  const intro = ctx.dishes?.length
    ? [
        `Напиши рецепты ровно этих известных блюд, по одному на каждое, в этом порядке, на ${ctx.servings} порц.:`,
        ...ctx.dishes.map(
          (d, i) =>
            `${i + 1}) ${d.name}` + (hasAirfryer ? (d.airfryer ? ' (можно приготовить в аэрогриле)' : ' (аэрогриль не использовать)') : ''),
        ),
        'title — название блюда из списка (можно уточнить гарнир). Это классические блюда: дай традиционный, проверенный рецепт ' +
          'с правильной техникой — супы варят в кастрюле на плите, котлеты и отбивные жарят на сковороде, запеканки пекут в духовке.',
      ]
    : [`Предложи ${ctx.count} разных классических блюд домашней кухни на ${ctx.servings} порц.: одно горячее второе, один суп или салат и одно блюдо на завтрак.`];
  const lines = [
    ...intro,
    'Каждый рецепт — 5–12 ингредиентов из сырых продуктов, 4–8 конкретных шагов: что нарезать, как, сколько минут, на каком огне или при какой температуре.',
    `Количества реалистичные для ${ctx.servings} порц. (например, 150–200 г мяса или рыбы и 60–80 г крупы или макарон на порцию).`,
    'Не используй магазинные полуфабрикаты и готовую еду как ингредиенты (готовая пицца, пельмени, наггетсы, готовые салаты).',
    hasAirfryer
      ? 'Аэрогриль — это компактная конвекционная духовка: в нём запекают и жарят мясо, рыбу, овощи, картофель; супы, каши, макароны и соусы в нём не готовят.'
      : '',
    ctx.frequentProducts.length
      ? `Для справки, пользователь часто покупает: ${ctx.frequentProducts.join(', ')}. Если продукт естественно подходит блюду — можно его использовать.`
      : '',
    !ctx.dishes?.length && ctx.promoProducts?.length
      ? `Для справки, сейчас в Ленте по акции: ${ctx.promoProducts.join(', ')}. ` +
        'В одном из рецептов (не во всех) можно взять 1–2 продукта из этого списка — только если они естественно подходят к классическому блюду. ' +
        'Название ингредиента пиши обычным словом (например, «Сливки», а не название товара).'
      : '',
    !ctx.dishes?.length && ctx.liked.length ? `Понравились блюда: ${ctx.liked.join('; ')}. Предлагай похожее по духу, но не повторяй.` : '',
    !ctx.dishes?.length && ctx.disliked.length ? `Не понравились: ${ctx.disliked.join('; ')}. Избегай похожего.` : '',
    !ctx.dishes?.length && ctx.avoidTitles.length ? `Не повторяй эти названия: ${ctx.avoidTitles.join('; ')}.` : '',
    ctx.foodNotes ? `Пожелания пользователя (важно соблюдать): ${ctx.foodNotes}` : '',
    'Формат ответа:',
    '{"recipes":[{"title":"Название","summary":"1–2 предложения","timeMinutes":30,"servings":2,"difficulty":"легко|средне|сложно",' +
      '"kcalPerServing":450,"tags":["ужин","курица"],"ingredients":[{"name":"Куриное филе","amount":400,"unit":"г",' +
      '"searchQuery":"куриное филе","optional":false}],"steps":["Шаг 1","Шаг 2"],' +
      '"photoPrompt":"creamy chicken fillet pieces in white sauce over fluffy rice, sprinkled with dill"}]}',
    `Единицы unit — только из списка: ${UNITS.join(', ')}. Для «по вкусу» amount = null. searchQuery — как искать продукт в магазине (1–3 слова, без брендов).`,
    'Специи и зелень для подачи помечай optional: true. Все тексты на русском, кроме photoPrompt.',
    'photoPrompt — на английском, 10–25 слов: как выглядит готовое блюдо на тарелке (основные компоненты, цвет, подача), без слов photo/camera.',
  ];
  return { system, user: lines.filter(Boolean).join('\n') };
}

/** JSON Schema for JSON Mode (kept loose on lengths; validateRecipe enforces the real rules). */
export const RECIPES_JSON_SCHEMA = {
  type: 'object',
  properties: {
    recipes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string' },
          summary: { type: 'string' },
          timeMinutes: { type: 'integer' },
          servings: { type: 'integer' },
          difficulty: { type: 'string', enum: [...DIFFICULTIES] },
          kcalPerServing: { type: 'integer' },
          tags: { type: 'array', items: { type: 'string' } },
          ingredients: {
            type: 'array',
            minItems: MIN_INGREDIENTS,
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                amount: { type: ['number', 'null'] },
                unit: { type: 'string', enum: [...UNITS] },
                searchQuery: { type: 'string' },
                optional: { type: 'boolean' },
              },
              required: ['name', 'amount', 'unit', 'searchQuery', 'optional'],
            },
          },
          steps: { type: 'array', minItems: 4, items: { type: 'string' } },
          photoPrompt: { type: 'string' },
        },
        required: ['title', 'summary', 'timeMinutes', 'servings', 'difficulty', 'tags', 'ingredients', 'steps', 'photoPrompt'],
      },
    },
  },
  required: ['recipes'],
} as const;

/** Short, secret-free description of a model reply for logs (shape, length, token usage). */
export function describeReply(res: unknown): Record<string, unknown> {
  const reply = replyOf(res);
  const usage = isObj(res) && isObj(res['usage']) ? res['usage'] : null;
  return {
    resType: Array.isArray(res) ? 'array' : typeof res,
    keys: isObj(res) ? Object.keys(res).slice(0, 8).join(',') : null,
    replyType: reply === null ? 'null' : typeof reply,
    replyChars: typeof reply === 'string' ? reply.length : isObj(reply) ? JSON.stringify(reply).length : 0,
    head: typeof reply === 'string' ? reply.slice(0, 160) : isObj(reply) ? JSON.stringify(reply).slice(0, 160) : null,
    usage,
  };
}

export async function generateRecipes(ai: AiBinding, model: string, ctx: RecipeContext, maxTokens = 3500) {
  const { system, user } = buildPrompt(ctx);
  const res = await ai.run(model, {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    max_tokens: maxTokens,
    temperature: 0.7,
    ...(JSON_MODE_MODELS.has(model) ? { response_format: { type: 'json_schema', json_schema: RECIPES_JSON_SCHEMA } } : {}),
  });
  return { ...parseRecipes(res), diag: describeReply(res) };
}

/**
 * One model call per named dish, in parallel (production check 2026-11-26: three detailed recipes in one
 * answer did not fit the token limit, so the JSON was cut off). Each dish tries the models in order.
 */
export async function generateForDishes(ai: AiBinding, models: string[], ctx: RecipeContext, reserveFallback?: () => Promise<boolean>) {
  const dishes = ctx.dishes ?? [];
  const results = await Promise.all(
    dishes.map(async (dish) => {
      const one: RecipeContext = { ...ctx, dishes: [dish], count: 1 };
      const tries: Record<string, unknown>[] = [];
      for (const [modelIndex, model] of models.entries()) {
        if (modelIndex > 0 && reserveFallback && !(await reserveFallback())) {
          tries.push({ model, error: 'daily_ai_limit' });
          break;
        }
        const t0 = Date.now();
        try {
          const out = await generateRecipes(ai, model, one, 2400);
          tries.push({ model, ms: Date.now() - t0, valid: out.recipes.length, reasons: out.reasons, usage: out.diag['usage'] });
          const r = out.recipes[0];
          if (r) return { recipe: r, model, tries };
        } catch (e) {
          tries.push({ model, ms: Date.now() - t0, error: e instanceof Error ? e.message.slice(0, 160) : 'error' });
        }
      }
      return { recipe: null, model: null, tries };
    }),
  );
  return results.map((r, i) => ({ dish: dishes[i]!.name, ...r }));
}

// ---------- ingredient → package quantity (deterministic) ----------

/** Ingredients usually already at home: not matched to products and not added to the basket. */
const STAPLES = /^(соль|перец( черный| чёрный)?( молотый)?|вода|сахар|растительное масло|подсолнечное масло|масло растительное|специи|лавровый лист)$/i;
export const isStaple = (name: string): boolean => STAPLES.test(name.trim());

/** "950г" → 950 (g), "1 кг" → 1000, "930мл" → 930 (ml), "1,5 л" → 1500, "10шт" → pieces 10. */
export function parsePackage(label: string | null): { grams?: number; ml?: number; pieces?: number } {
  if (!label) return {};
  // Multipacks and labels with several quantity/unit pairs are ambiguous: don't take the first number.
  if (/\d+(?:[.,]\d+)?\s*[xх×*]\s*\d+(?:[.,]\d+)?/i.test(label)) return {};
  if (/\d+\s*(?:упаков(?:ка|ки|ок)|пакет(?:а|ов|ы|и|ик|ика|ики|иков)?|пачк(?:а|и|ек))\s*(?:по|из)?\s*\d+(?:[.,]\d+)?\s*(?:кг|г|гр|мл|л|шт)/i.test(label)) return {};
  const matches = [...label.matchAll(/(\d+(?:[.,]\d+)?)\s*(кг|г|гр|мл|л|шт)/gi)];
  if (matches.length !== 1) return {};
  const m = matches[0]!;
  const n = Number(m[1]!.replace(',', '.'));
  const u = m[2]!.toLowerCase();
  if (!Number.isFinite(n) || n <= 0) return {};
  if (u === 'кг') {
    const grams = Math.ceil(n * 1000);
    return Number.isSafeInteger(grams) && grams > 0 ? { grams } : {};
  }
  if (u === 'г' || u === 'гр') {
    const grams = Math.ceil(n);
    return Number.isSafeInteger(grams) && grams > 0 ? { grams } : {};
  }
  if (u === 'л') {
    const ml = Math.ceil(n * 1000);
    return Number.isSafeInteger(ml) && ml > 0 ? { ml } : {};
  }
  if (u === 'мл') {
    const ml = Math.ceil(n);
    return Number.isSafeInteger(ml) && ml > 0 ? { ml } : {};
  }
  return Number.isSafeInteger(n) ? { pieces: n } : {};
}

const ceilDiv = (a: number, b: number) => Math.trunc((a + b - 1) / b);

/**
 * How much of a catalog product to buy for one ingredient: weighed goods in grams (10 g steps),
 * piece goods in whole packs. Counted ingredients are never converted to grams for weighed goods.
 */
export function purchaseQuantityMilli(
  ing: Pick<RecipeIngredient, 'amount' | 'unit'>,
  product: { isWeight: boolean; packageLabel: string | null; grossGrams: number | null },
): number {
  const amount = ing.amount ?? 0;
  const grams = ing.unit === 'г' ? amount : ing.unit === 'кг' ? amount * 1000 : null;
  const ml = ing.unit === 'мл' ? amount : ing.unit === 'л' ? amount * 1000 : null;
  if (product.isWeight) {
    // A weighed SKU is priced per kg. Never invent a gram weight for pieces or convert ml to grams.
    if (grams === null || grams <= 0) return 0;
    return Math.max(10, ceilDiv(Math.ceil(grams), 10) * 10);
  }
  const pkg = parsePackage(product.packageLabel);
  const packGrams = pkg.grams ?? (product.grossGrams && !pkg.ml && !pkg.pieces ? product.grossGrams : undefined);
  let packs: number;
  if (grams !== null) {
    if (!packGrams) return 0;
    packs = ceilDiv(Math.ceil(grams), packGrams);
  } else if (ml !== null) {
    if (!pkg.ml) return 0;
    packs = ceilDiv(Math.ceil(ml), pkg.ml);
  } else if (ing.unit === 'шт') {
    packs = pkg.pieces ? ceilDiv(Math.ceil(amount), pkg.pieces) : Math.max(1, Math.ceil(amount));
  } else {
    return 0;
  }
  return packs > 0 && packs <= 20 ? packs * 1000 : 0;
}

// ---------- dish photo (text-to-image, free allocation) ----------

/**
 * FLUX.2 [klein] 4B (Apache-2.0, fixed 4 steps, multipart input) — much more realistic than flux-1-schnell,
 * which produced generic "stew in a bowl" pictures (owner feedback 2026-11-26). 1024×768 = 4 output tiles ≈ 104 Neurons.
 */
export const IMAGE_MODEL = '@cf/black-forest-labs/flux-2-klein-4b';
export const FALLBACK_IMAGE_MODEL = '@cf/black-forest-labs/flux-1-schnell';

/**
 * The image model only understands English, so the prompt is built from the recipe's English photoPrompt
 * (written by the text model; for older recipes it is created on demand — see describeDishInEnglish).
 */
export function imagePrompt(r: { title: string; photoPrompt: string | null }): string {
  const what = r.photoPrompt ?? `a home-cooked dish called "${r.title}"`;
  return (
    `Realistic photo of ${what}. Home-cooked, exactly as described, portion for two, ` +
    'served on a simple white plate on a kitchen table, natural window light, photographed from slightly above with a phone camera, ' +
    'true-to-life colors and textures, no extra dishes or ingredients that are not described. No text, no people, no hands.'
  ).slice(0, 2000);
}

const PHOTO_SCHEMA = {
  type: 'object',
  properties: { photoPrompt: { type: 'string' } },
  required: ['photoPrompt'],
} as const;

/** One small text call: an accurate English description of how the finished dish looks. */
export async function describeDishInEnglish(
  ai: AiBinding,
  r: { title: string; summary: string; ingredientNames: string[] },
): Promise<string | null> {
  const res = await ai.run(DEFAULT_AI_MODEL, {
    messages: [
      { role: 'system', content: 'You describe dishes for a food photographer. Reply with one JSON object only.' },
      {
        role: 'user',
        content:
          `Dish (Russian): «${r.title}». ${r.summary}\nIngredients: ${r.ingredientNames.join(', ')}.\n` +
          'Write photoPrompt: 15–30 English words describing exactly what the finished dish looks like on the plate — ' +
          'the dish type (e.g. fried eggs in a pan, chopped salad, soup in a bowl), the visible main ingredients, how they are cut and cooked, colours. ' +
          'Do not add ingredients that are not listed. Do not mention camera or photo.',
      },
    ],
    max_tokens: 200,
    temperature: 0.2,
    response_format: { type: 'json_schema', json_schema: PHOTO_SCHEMA },
  });
  const json = extractJson(replyOf(res));
  return isObj(json) ? clean(json['photoPrompt'], 400) : null;
}

/** Detects the image type from the base64 magic bytes. */
export function mimeOfBase64(b64: string): 'image/jpeg' | 'image/png' | 'image/webp' | null {
  if (b64.startsWith('/9j/')) return 'image/jpeg';
  if (b64.startsWith('iVBOR')) return 'image/png';
  if (b64.startsWith('UklGR')) return 'image/webp';
  return null;
}

function imageOf(res: unknown): { b64: string; mime: 'image/jpeg' | 'image/png' | 'image/webp' } {
  let img = isObj(res) ? res['image'] : null;
  if (typeof img === 'string' && img.startsWith('data:')) img = img.slice(img.indexOf(',') + 1);
  const mime = typeof img === 'string' ? mimeOfBase64(img) : null;
  if (typeof img !== 'string' || !mime || img.length < 100 || img.length > 1_800_000 || !/^[A-Za-z0-9+/]+$/.test(img.slice(0, 200))) {
    const shape = res instanceof ReadableStream ? 'stream' : isObj(res) ? `keys=${Object.keys(res).join(',')}` : typeof res;
    throw new Error(`image_invalid(${shape}, ${typeof img === 'string' ? `len=${img.length} head=${img.slice(0, 8)}` : typeof img})`);
  }
  return { b64: img, mime };
}

/** Generates the dish photo; klein-4b first (multipart input), flux-1-schnell as fallback. */
export async function generateDishImage(
  ai: AiBinding,
  prompt: string,
): Promise<{ b64: string; mime: 'image/jpeg' | 'image/png' | 'image/webp'; model: string; note?: string }> {
  try {
    const form = new FormData();
    form.append('prompt', prompt);
    form.append('width', '768');
    form.append('height', '576');
    // FormData has no public serialized body/boundary: let Response encode it (pattern from Cloudflare's docs).
    const encoded = new Response(form);
    const res = await ai.run(IMAGE_MODEL, { multipart: { body: encoded.body, contentType: encoded.headers.get('content-type') ?? '' } });
    return { ...imageOf(res), model: IMAGE_MODEL };
  } catch (e) {
    const note = `klein_failed: ${e instanceof Error ? e.message.slice(0, 160) : 'error'}`;
    console.warn('image: klein failed, falling back', note);
    // flux-1-schnell accepts only { prompt, steps } — it rejects `seed` (error 5006, production check).
    const res = await ai.run(FALLBACK_IMAGE_MODEL, { prompt, steps: 8 });
    return { ...imageOf(res), model: FALLBACK_IMAGE_MODEL, note };
  }
}

/** base64 → bytes; native Uint8Array.fromBase64 when available (cheap on the 10 ms CPU budget). */
export function base64Bytes(b64: string): Uint8Array {
  const native = (Uint8Array as unknown as { fromBase64?: (s: string) => Uint8Array }).fromBase64;
  if (native) return native(b64);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
