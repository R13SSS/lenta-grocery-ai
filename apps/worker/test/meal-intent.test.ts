import { describe, expect, it } from 'vitest';
import { parseMealIntent } from '../src/meal-intent.js';

describe('parseMealIntent', () => {
  it('extracts numeric constraints from natural Russian wording', () => {
    expect(parseMealIntent('На 3 дня, на 2 человек, бюджет до 1.5 тыс ₽, готовить максимум 30 минут'))
      .toMatchObject({ budgetKop: 150000, days: 3, servings: 2, maxCookMinutes: 30 });
  });
  it('understands quick, economy, variety and waste-reduction hints', () => {
    expect(parseMealIntent('Хочу дешево, быстро, разнообразно и чтобы продукты не оставались'))
      .toMatchObject({ hints: ['quick', 'economical', 'variety', 'min-waste'] });
  });
  it('recognizes clear ingredient bans without turning general phrases into bans', () => {
    expect(parseMealIntent('Не хочу курицу, без грибов и молочки'))
      .toMatchObject({ exclusions: ['курица', 'грибы', 'молочные продукты'] });
    expect(parseMealIntent('Не хочу долго готовить'))
      .toMatchObject({ exclusions: [], hints: ['quick'] });
  });
  it('keeps unrecognized intent text without inventing constraints', () => {
    expect(parseMealIntent('Что-нибудь уютное на выходные')).toMatchObject({
      budgetKop: null, days: null, servings: null, maxCookMinutes: null, exclusions: [], hints: [],
    });
  });
  it('does not mistake days or serving counts for budget', () => {
    expect(parseMealIntent('До 3 дней и 2 человек'))
      .toMatchObject({ budgetKop: null, days: 3, servings: 2 });
  });
  it('does not parse unreasonable numeric values as constraints', () => {
    expect(parseMealIntent('На 99 дней и 999 человек')).toMatchObject({ days: null, servings: null });
  });
});
