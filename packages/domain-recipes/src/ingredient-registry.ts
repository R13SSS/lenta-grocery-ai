import type { CanonicalIngredient } from './ingredients.js';
/** Starter registry. Coarse classes are food-group labels, not package/allergen certification. */
export const INGREDIENT_DIET_SOURCES = [
 'https://iris.who.int/bitstream/handle/10665/349086/WHO-EURO-2021-4007-43766-61591-eng.pdf',
 'https://www.vrg.org/ingredients/',
] as const;
const sourcePlant='Whole plant-food group classification; WHO Europe plant-based diet definitions.';
const sourceAnimal='Meat-derived food group; excluded from vegetarian/vegan diets per WHO Europe and VRG definitions.';
const sourceFish='Fish/seafood food group; excluded from vegetarian/vegan patterns per WHO Europe definitions.';
const sourceDairy='Milk/dairy group; excluded from vegan diets per WHO Europe and VRG definitions.';
const sourceEgg='Egg group; excluded from vegan diets per WHO Europe and VRG definitions.';
const mk=(id:string,name:string,aliases:string[],cls:'plant'|'animal'|'fish'|'dairy'|'egg',evidence:string):CanonicalIngredient=>({id,displayName:name,aliases,dietClass:cls,dietClassReviewed:true,dietClassEvidence:evidence});
const p=(id:string,name:string,...a:string[])=>mk(id,name,a,'plant',sourcePlant);
const m=(id:string,name:string,...a:string[])=>mk(id,name,a,'animal',sourceAnimal);
const f=(id:string,name:string,...a:string[])=>mk(id,name,a,'fish',sourceFish);
const d=(id:string,name:string,...a:string[])=>mk(id,name,a,'dairy',sourceDairy);
const e=(id:string,name:string,...a:string[])=>mk(id,name,a,'egg',sourceEgg);
/** Generic aliases are deliberately excluded to avoid accidental collisions. */
export const CANONICAL_INGREDIENTS: readonly CanonicalIngredient[] = [
p('potato','Картофель','картошка'),p('carrot','Морковь','морковка'),p('onion','Лук репчат','репчатый лук','лук'),p('garlic','Чеснок','чесночок'),
p('tomato','Помидор','томаты','томат'),p('cucumber','Огурец','огурцы'),p('bell-pepper','Перец сладкий','болгарский перец'),
p('zucchini','Кабачок','кабачки'),p('eggplant','Баклажан','баклажаны'),p('broccoli','Брокколи','капуста брокколи'),
p('cauliflower','Цветная капуста','цветная'),p('white-cabbage','Капуста белокочанная','белая капуста'),p('spinach','Шпинат'),
p('lettuce','Салат листовой','листья салата'),p('arugula','Руккола','рукола'),p('parsley','Петрушка','зелень петрушки'),p('dill','Укроп','зелень укропа'),
p('mushroom','Шампиньоны','шампиньон'),p('apple','Яблоко','яблоки'),p('pear','Груша','груши'),p('banana','Банан','бананы'),
p('orange','Апельсин','апельсины'),p('lemon','Лимон','лимоны'),p('strawberry','Клубника','клубничка'),p('blueberry','Голубика','черника'),
p('avocado','Авокадо'),p('oats','Овсяные хлопья','овсянка','геркулес'),p('buckwheat','Гречка','гречневая крупа'),p('rice','Рис','рисовая крупа'),
p('millet','Пшено','пшенная крупа'),p('bulgur','Булгур'),p('quinoa','Киноа'),p('pasta','Макароны','паста'),p('wheat-flour','Пшеничная мука','мука пшеничная'),
p('bread','Хлеб','хлеб пшеничный'),p('lentils','Чечевица','чечевица сухая'),p('chickpeas','Нут','турецкий горох'),p('beans','Фасоль','фасоль сухая'),
p('peas','Зелёный горошек','зеленый горошек'),p('soybeans','Соевые бобы','соя'),p('tofu','Тофу','соевый сыр тофу'),
p('walnuts','Грецкие орехи','грецкий орех'),p('almonds','Миндаль','миндальные орехи'),p('peanuts','Арахис','земляной орех'),
p('cashews','Кешью','орех кешью'),p('sunflower-seeds','Семена подсолнечника','семечки подсолнечника'),p('pumpkin-seeds','Тыквенные семечки'),
p('chia-seeds','Семена чиа','чиа'),p('flax-seeds','Семена льна','лен семена'),p('sesame','Кунжут','семена кунжута'),
p('olive-oil','Оливковое масло','масло оливковое'),p('sunflower-oil','Подсолнечное масло','масло подсолнечное'),
p('tomato-paste','Томатная паста','паста томатная'),p('cocoa','Какао порошок','какао'),p('sugar','Сахар','сахар белый'),
p('salt','Соль','соль поваренная'),p('black-pepper','Перец чёрный','черный перец'),p('paprika','Паприка','паприка молотая'),
p('cinnamon','Корица','корица молотая'),p('ginger','Имбирь','корень имбиря'),
d('milk','Молоко','молоко коровье'),d('cream','Сливки','сливки молочные'),d('sour-cream','Сметана','сметана'),
d('yogurt','Йогурт натуральный','натуральный йогурт'),d('kefir','Кефир'),d('cottage-cheese','Творог','творог молочный'),
d('hard-cheese','Сыр твёрдый','сыр твердый','твёрдый сыр','твердый сыр'),d('mozzarella','Моцарелла','сыр моцарелла'),d('butter','Сливочное масло','масло сливочное'),
e('chicken-egg','Яйцо куриное','куриные яйца','яйца'),m('chicken','Курица','куриное мясо'),m('turkey','Индейка','мясо индейки'),
m('beef','Говядина','говяжье мясо'),m('pork','Свинина','свиное мясо'),m('lamb','Баранина','мясо баранины'),
m('minced-beef','Фарш говяжий','говяжий фарш'),m('bacon','Бекон'),m('sausage','Колбаса','колбаса мясная'),
m('ham','Ветчина','ветчина мясная'),m('gelatin','Желатин','желатин пищевой'),
f('salmon','Лосось','сёмга','семга'),f('trout','Форель'),f('cod','Треска'),f('herring','Сельдь','селедка'),
f('tuna','Тунец'),f('shrimp','Креветки','креветка'),f('squid','Кальмар','кальмары'),f('mussels','Мидии','мидия'),
{ id:'honey',displayName:'Мёд',aliases:['мед натуральный'],dietClass:'unknown' },
{ id:'stock',displayName:'Бульон',aliases:['куриный бульон','овощной бульон','бульон кубик'],dietClass:'unknown' },
];
