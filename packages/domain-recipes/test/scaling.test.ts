import { describe, expect, it } from 'vitest';
import { scaleIngredientLine } from '../src/scaling.js';

describe('conservative ingredient scaling', () => {
  it('scales simple quantities and keeps the original line available', () => {
    expect(scaleIngredientLine('250 г помидоров', 2, 4)).toMatchObject({
      originalText: '250 г помидоров', scaledText: '500 г помидоров', status: 'scaled',
    });
  });
  it('supports unitless counts such as eggs', () => {
    expect(scaleIngredientLine('2 яйца', 2, 3).scaledText).toBe('3 яйца');
  });
  it('does not scale ranges or packaging measures', () => {
    expect(scaleIngredientLine('2–3 шт. яйца', 2, 4).status).toBe('unchanged');
    expect(scaleIngredientLine('2 упаковки творога', 2, 4).status).toBe('unchanged');
  });
  it('does not scale unquantified ingredients', () => {
    expect(scaleIngredientLine('соль по вкусу', 2, 4).scaledText).toBe('соль по вкусу');
  });
  it('refuses invalid servings', () => {
    expect(scaleIngredientLine('1 л воды', 0, 4).status).toBe('unchanged');
  });
});
