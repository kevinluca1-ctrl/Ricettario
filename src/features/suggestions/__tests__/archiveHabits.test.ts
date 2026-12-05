import { usualServings, usualTerms, type HabitRow } from '../archiveHabits';

const row = (patch: Partial<HabitRow>): HabitRow => ({
  cuisine: null,
  course: null,
  tags: [],
  servings: 4,
  ...patch,
});

describe('usualTerms', () => {
  const rows = [
    row({ cuisine: 'italian', course: 'main', tags: ['quick', 'vegetarian'] }),
    row({ cuisine: 'sardinian', course: 'main', tags: ['quick'] }),
    row({ cuisine: 'italian', course: 'dessert', tags: ['quick', 'quick'] }),
    row({ cuisine: 'sardinian', tags: ['vegetarian', 'party'] }),
    row({ cuisine: 'italian' }),
  ];

  it('ranks the terms of a field by use', () => {
    expect(usualTerms(rows, 'cuisine')).toEqual(['italian', 'sardinian']);
    expect(usualTerms(rows, 'course')).toEqual(['main']);
  });

  it('counts a tag once per recipe', () => {
    expect(usualTerms(rows, 'tags')).toEqual(['quick', 'vegetarian']);
  });

  it('keeps the order first seen on a tie and respects limit and minimum', () => {
    expect(usualTerms(rows, 'tags', { minUses: 1 })).toEqual(['quick', 'vegetarian', 'party']);
    expect(usualTerms(rows, 'cuisine', { limit: 1 })).toEqual(['italian']);
    expect(usualTerms([], 'tags')).toEqual([]);
  });
});

describe('usualServings', () => {
  it('takes the most common servings, the smaller one on a tie', () => {
    expect(usualServings([row({ servings: 2 }), row({ servings: 4 }), row({ servings: 2 })])).toBe(
      2,
    );
    expect(usualServings([row({ servings: 6 }), row({ servings: 2 })])).toBe(2);
  });

  it('is null without recipes and ignores invalid servings', () => {
    expect(usualServings([])).toBeNull();
    expect(usualServings([row({ servings: 0 })])).toBeNull();
  });
});
