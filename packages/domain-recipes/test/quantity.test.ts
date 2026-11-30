import { describe, expect, it } from 'vitest';
import { parseLeadingQuantity } from '../src/quantity.js';

describe('conservative leading quantity parser', () => {
  it('recognizes decimal values and basic units', () => {
    expect(parseLeadingQuantity('250 г помидоров')).toMatchObject({ status: 'parsed', amount: 250, unit: 'g', remainder: 'помидоров' });
    expect(parseLeadingQuantity('1,5 л воды')).toMatchObject({ status: 'parsed', amount: 1.5, unit: 'l', remainder: 'воды' });
  });
  it('handles fractions and mixed fractions', () => {
    expect(parseLeadingQuantity('1/2 ч.л. соли')).toMatchObject({ status: 'parsed', amount: 0.5, unit: 'tsp' });
    expect(parseLeadingQuantity('1 1/2 стакана молока')).toMatchObject({ status: 'parsed', amount: 1.5, unit: 'cup' });
  });
  it('recognizes multi-word spoon units and unsupported count measures', () => {
    expect(parseLeadingQuantity('2 столовые ложки сахара')).toMatchObject({ status: 'parsed', amount: 2, unit: 'tbsp', remainder: 'сахара' });
    expect(parseLeadingQuantity('1 чайная ложка соли')).toMatchObject({ status: 'parsed', amount: 1, unit: 'tsp', remainder: 'соли' });
    expect(parseLeadingQuantity('1 ст. ложка сахара')).toMatchObject({ status: 'parsed', amount: 1, unit: 'tbsp', remainder: 'сахара' });
    expect(parseLeadingQuantity('1 ч. ложка соли')).toMatchObject({ status: 'parsed', amount: 1, unit: 'tsp', remainder: 'соли' });
    expect(parseLeadingQuantity('2 зубчика чеснока')).toMatchObject({ status: 'unparsed', reason: 'unsupported-unit' });
  });
  it('handles unitless count ingredients', () => {
    expect(parseLeadingQuantity('2 яйца')).toMatchObject({ status: 'parsed', amount: 2, remainder: 'яйца' });
  });
  it('does not silently parse ranges or unknown package measures', () => {
    expect(parseLeadingQuantity('2–3 шт. яйца')).toMatchObject({ status: 'unparsed', reason: 'range' });
    expect(parseLeadingQuantity('2 упаковки творога')).toMatchObject({ status: 'unparsed', reason: 'unsupported-unit' });
  });
  it('leaves lines with no leading quantity untouched', () => {
    expect(parseLeadingQuantity('соль по вкусу')).toMatchObject({ status: 'unparsed', reason: 'no-leading-quantity' });
  });
});
