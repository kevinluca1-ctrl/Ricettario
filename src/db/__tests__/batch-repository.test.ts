import {
  failReading,
  finishReading,
  keepCollected,
  listBatch,
  readAgain,
  startReading,
  waitingRecipes,
} from '../repositories/batch';
import { getDraft, keepDraft, listDrafts, removeDraft } from '../repositories/drafts';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

let db: AppDb;
beforeEach(async () => {
  db = await createTestDb();
});
const collect = (id: string, payload = '{}') => keepCollected(db, { id, payload }, 1);
const places = () => listBatch(db).map((row) => [row.id, row.batchPosition, row.batchState]);

it('keeps the recipes in the order they were collected, also when one is changed later', () => {
  collect('a');
  collect('b');
  collect('a', '{"x":1}');
  expect(places()).toEqual([
    ['a', 1, 'collecting'],
    ['b', 2, 'collecting'],
  ]);
  expect(getDraft(db, 'a')).toMatchObject({ kind: 'import', payload: '{"x":1}', title: '' });
});

it('leaves drafts of single recipes out', () => {
  keepDraft(db, { id: 'x', kind: 'new', recipeId: null, title: 'Risotto', payload: '{}' });
  collect('a');
  expect(places()).toHaveLength(1);
  expect(listDrafts(db).find((row) => row.id === 'x')?.batchPosition).toBeNull();
});

it('goes from collected to read, or says why not', () => {
  collect('a');
  collect('b');
  expect(waitingRecipes(db)).toEqual([]);
  startReading(db);
  expect(waitingRecipes(db).map((row) => row.id)).toEqual(['a', 'b']);
  finishReading(db, 'a', { title: 'Risotto', payload: '{"done":1}' }, 5);
  failReading(db, 'b', 'ai_not_a_recipe');
  expect(listBatch(db)).toMatchObject([
    { title: 'Risotto', payload: '{"done":1}', batchState: 'read', updatedAt: 5 },
    { batchState: 'failed', batchProblem: 'ai_not_a_recipe' },
  ]);
  readAgain(db, 'b');
  expect(waitingRecipes(db)).toMatchObject([{ id: 'b', batchProblem: null }]);
});

it('writes nothing for a recipe that was removed while it was being read', () => {
  collect('a');
  startReading(db);
  removeDraft(db, 'a');
  finishReading(db, 'a', { title: 'Risotto', payload: '{}' });
  failReading(db, 'a', 'ai_invalid');
  expect(listBatch(db)).toEqual([]);
});

it('stays one of several while somebody works on it', () => {
  collect('a');
  startReading(db);
  finishReading(db, 'a', { title: 'Risotto', payload: '{}' });
  keepDraft(db, { id: 'a', kind: 'import', recipeId: null, title: 'Risotto verde', payload: '{}' });
  expect(listBatch(db)).toMatchObject([
    { title: 'Risotto verde', batchPosition: 1, batchState: 'read' },
  ]);
});
