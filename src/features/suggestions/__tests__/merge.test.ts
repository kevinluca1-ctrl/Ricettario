import {
  canSuggest,
  clearSuggestions,
  confirmAll,
  confirmField,
  editField,
  isEmptyValue,
  mergeSuggestions,
  suggestedKeys,
  type FieldStates,
} from '../merge';

type Form = { title: string; cuisine: string; difficulty: string | null; themeIds: string[] };
const EMPTY: Form = { title: '', cuisine: '', difficulty: null, themeIds: [] };

function fields(values: Partial<Form> = {}): FieldStates<Form> {
  const all = { ...EMPTY, ...values };
  return {
    title: { value: all.title },
    cuisine: { value: all.cuisine },
    difficulty: { value: all.difficulty },
    themeIds: { value: all.themeIds },
  };
}

const crème = {
  title: 'Crème brûlée',
  cuisine: 'cuisine.french',
  difficulty: 'medium',
  themeIds: ['theme.christmas'],
};

describe('isEmptyValue and canSuggest', () => {
  it('treats blank strings, null and empty lists as empty', () => {
    expect(['', '  ', null, undefined, []].every(isEmptyValue)).toBe(true);
    expect([0, 'x', ['a'], false].some(isEmptyValue)).toBe(false);
  });

  it('lets suggestions into empty or still suggested fields only', () => {
    expect(canSuggest({ value: '' })).toBe(true);
    expect(canSuggest({ value: 'x', suggestedBy: 'dictionary' })).toBe(true);
    expect(canSuggest({ value: 'x' })).toBe(false);
  });
});

describe('mergeSuggestions', () => {
  it('fills empty fields and marks them with the source', () => {
    const next = mergeSuggestions(fields(), crème, 'dictionary');
    expect(next.cuisine).toEqual({ value: 'cuisine.french', suggestedBy: 'dictionary' });
    expect(suggestedKeys(next)).toEqual(['title', 'cuisine', 'difficulty', 'themeIds']);
  });

  it('never overwrites what the user typed', () => {
    const typed = fields({ title: 'creme brulee', cuisine: 'cuisine.italian' });
    const next = mergeSuggestions(typed, crème, 'dictionary');
    expect(next.title).toEqual({ value: 'creme brulee' });
    expect(next.cuisine).toEqual({ value: 'cuisine.italian' });
    expect(next.difficulty).toEqual({ value: 'medium', suggestedBy: 'dictionary' });
  });

  it('replaces older unconfirmed suggestions, but not with empty values', () => {
    const once = mergeSuggestions(fields(), crème, 'dictionary');
    const twice = mergeSuggestions(once, { cuisine: 'cuisine.spanish', difficulty: null }, 'ai');
    expect(twice.cuisine).toEqual({ value: 'cuisine.spanish', suggestedBy: 'ai' });
    expect(twice.difficulty).toEqual({ value: 'medium', suggestedBy: 'dictionary' });
  });

  it('does not change the input', () => {
    const start = fields();
    mergeSuggestions(start, crème, 'dictionary');
    expect(start).toEqual(fields());
  });
});

describe('confirming and clearing', () => {
  const suggested = mergeSuggestions(fields(), crème, 'dictionary');

  it('editing one field confirms only that field', () => {
    const next = editField(suggested, 'difficulty', 'hard');
    expect(next.difficulty).toEqual({ value: 'hard' });
    expect(suggestedKeys(next)).toEqual(['title', 'cuisine', 'themeIds']);
    // A later suggestion leaves the edited field alone.
    expect(mergeSuggestions(next, { difficulty: 'easy' }, 'ai').difficulty).toEqual({
      value: 'hard',
    });
  });

  it('confirms one field or all', () => {
    expect(confirmField(suggested, 'cuisine').cuisine).toEqual({ value: 'cuisine.french' });
    expect(suggestedKeys(confirmAll(suggested))).toEqual([]);
    expect(confirmAll(suggested).themeIds).toEqual({ value: ['theme.christmas'] });
  });

  it('removes unconfirmed suggestions and keeps the rest', () => {
    const partly = confirmField(editField(suggested, 'title', 'Meine Crème'), 'cuisine');
    const cleared = clearSuggestions(partly, EMPTY);
    expect(cleared).toEqual({
      title: { value: 'Meine Crème' },
      cuisine: { value: 'cuisine.french' },
      difficulty: { value: null },
      themeIds: { value: [] },
    });
  });
});
