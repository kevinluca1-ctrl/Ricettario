/** @jest-environment node */
import { aisleOf, groupByAisle } from '../aisles';

describe('aisles', () => {
  it('maps categories to aisles, and unknown ones to other', () => {
    expect(aisleOf('vegetable')).toBe('produce');
    expect(aisleOf('egg')).toBe('dairy');
    expect(aisleOf('cured_meat')).toBe('meatFish');
    expect(aisleOf('pasta')).toBe('pantry');
    expect(aisleOf(null)).toBe('other');
    expect(aisleOf('something_new')).toBe('other');
  });

  it('groups open items in walking order and puts checked ones last', () => {
    const items = [
      { id: 'milk', category: 'dairy', checked: false },
      { id: 'tomato', category: 'vegetable', checked: false },
      { id: 'rice', category: 'grain', checked: true },
      { id: 'mystery', category: null, checked: false },
    ];
    expect(groupByAisle(items).map((g) => [g.aisle, g.items.map((i) => i.id)])).toEqual([
      ['produce', ['tomato']],
      ['dairy', ['milk']],
      ['other', ['mystery']],
      ['done', ['rice']],
    ]);
  });
});
