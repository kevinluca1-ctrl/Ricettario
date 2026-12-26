import { draftRecipeSchema } from '@/features/import/draft';

import { batchCounts, collectedPayload, linksIn, nextToCheck, stateOf, workOf } from '../batch';

const page = (name: string) => ({
  path: `photos/${name}.jpg`,
  thumbPath: null,
  width: 1,
  height: 2,
});
const recipe = draftRecipeSchema.parse({
  title: { value: 'Focaccia', confidence: 'high' },
  language: 'it',
  ingredients: [{ rawText: 'farina', name: 'farina' }],
  steps: [{ text: 'Impastare.' }],
  source: { kind: 'photo_text' },
});
const row = (id: string, state: string, source: object = {}) => ({
  id,
  batchState: state as 'read',
  batchProblem: null,
  payload: JSON.stringify({ source, files: [] }),
});

describe('links pasted one below the other', () => {
  it('finds each once, whatever stands around them', () => {
    expect(
      linksIn(
        'Schau mal: https://a.example/pasta, und\nhttps://b.example/pane.\nhttps://a.example/pasta',
      ),
    ).toEqual(['https://a.example/pasta', 'https://b.example/pane']);
    expect(linksIn('Nudeln mit Butter')).toEqual([]);
  });
});

describe('a collected recipe', () => {
  it('comes back with its pages or its link, and its files belong to the draft', () => {
    const stored = collectedPayload({ pages: [page('a'), page('b')], link: '' });
    expect(workOf(stored)).toMatchObject({ link: '', recipe: null, questions: 0 });
    expect(workOf(stored).pages.map((item) => item.path)).toEqual(['photos/a.jpg', 'photos/b.jpg']);
    expect(JSON.parse(stored).files).toEqual(['photos/a.jpg', 'photos/b.jpg']);
    expect(workOf(collectedPayload({ pages: [], link: 'https://a.example/' })).link).toBe(
      'https://a.example/',
    );
  });

  it('is unreadable without harm', () => {
    expect(workOf('broken')).toMatchObject({ pages: [], link: '', recipe: null });
  });
});

describe('where a recipe stands', () => {
  it('is being read only while the reader has it', () => {
    expect(stateOf(row('a', 'waiting'), null)).toBe('waiting');
    expect(stateOf(row('a', 'waiting'), 'a')).toBe('reading');
    expect(stateOf(row('a', 'failed'), null)).toBe('failed');
  });

  it('has questions until they are answered', () => {
    expect(stateOf(row('a', 'read', { recipe, questions: 2 }), null)).toBe('questions');
    expect(stateOf(row('a', 'read', { recipe, questions: 0 }), null)).toBe('ready');
  });

  // Opened by hand and read there with better photos.
  it('is ready once it holds a recipe, also after it had failed', () => {
    expect(stateOf(row('a', 'failed', { recipe }), null)).toBe('ready');
  });
});

describe('from one to the next', () => {
  const rows = [
    row('a', 'read', { recipe }),
    row('b', 'failed'),
    row('c', 'read', { recipe, questions: 1 }),
    row('d', 'waiting'),
  ];
  it('goes on with the next one that can be checked, then from the start', () => {
    expect(nextToCheck(rows, null)).toBe('a');
    expect(nextToCheck(rows, 'a')).toBe('c');
    expect(nextToCheck(rows, 'c')).toBe('a');
    expect(nextToCheck([rows[2]!, rows[3]!], 'c')).toBeNull();
    // Saved and gone already: the first that is left.
    expect(nextToCheck(rows, 'gone')).toBe('a');
  });

  it('counts them for the overview', () => {
    expect(batchCounts(rows, 'd')).toEqual({
      all: 4,
      collecting: 0,
      toCheck: 2,
      open: 1,
      failed: 1,
    });
  });
});
