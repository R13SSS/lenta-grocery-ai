import {describe,it,expect} from 'vitest';
import {CANONICAL_INGREDIENTS,INGREDIENT_DIET_SOURCES} from '../src/ingredient-registry.js';
import {buildIngredientAliasIndex,resolveIngredientName,ingredientClassesForCompatibility} from '../src/ingredients.js';
describe('reviewed starter ingredient registry',()=>{const index=buildIngredientAliasIndex(CANONICAL_INGREDIENTS);
it('contains a meaningful starter vocabulary and no duplicate canonical IDs',()=>{expect(CANONICAL_INGREDIENTS.length).toBeGreaterThan(70);expect(new Set(CANONICAL_INGREDIENTS.map(x=>x.id)).size).toBe(CANONICAL_INGREDIENTS.length)});
it('resolves Russian aliases and case/punctuation normalization',()=>{expect(resolveIngredientName('  КАРТОШКА!! ',index)).toMatchObject({status:'resolved',ingredientId:'potato'});expect(resolveIngredientName('сёмга',index)).toMatchObject({status:'resolved',ingredientId:'salmon'})});
it('diet groups are reviewed and carry evidence while uncertain items remain unknown',()=>{const classes=ingredientClassesForCompatibility(CANONICAL_INGREDIENTS);expect(classes.milk).toBe('dairy');expect(classes.salmon).toBe('fish');expect(classes.chicken).toBe('animal');expect(classes.honey).toBe('unknown');expect(INGREDIENT_DIET_SOURCES.length).toBe(2)});
it('unrecognized and quantity-bearing text is not guessed',()=>{expect(resolveIngredientName('2 кг неизвестной приправы',index).status).toBe('unresolved')})});
