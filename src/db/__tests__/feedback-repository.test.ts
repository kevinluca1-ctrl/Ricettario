import {
  confirmFeedback,
  feedbackDraft,
  finishedNews,
  keepSaid,
  listFeedback,
  markSent,
  markTold,
  openFeedback,
  setProgress,
  waitingFeedback,
} from '../repositories/feedback';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

let db: AppDb;
beforeEach(async () => {
  db = await createTestDb();
});
const send = (id: string, at: number) => {
  keepSaid(db, { id, said: `said ${id}`, page: 'cooking' }, at);
  confirmFeedback(db, id, { title: `Title ${id}`, payload: '{}' }, at);
};

it('keeps what is being said, and forgets it when it was emptied', () => {
  keepSaid(db, { id: 'a', said: 'The oven', page: 'cooking' }, 1);
  keepSaid(db, { id: 'a', said: 'The oven temperature', page: 'cooking' }, 2);
  expect(feedbackDraft(db)).toMatchObject({
    id: 'a',
    said: 'The oven temperature',
    page: 'cooking',
  });
  expect(listFeedback(db)).toEqual([]);
  keepSaid(db, { id: 'a', said: '  ', page: 'cooking' }, 3);
  expect(feedbackDraft(db)).toBeNull();
});

it('waits after it was confirmed, the oldest first, until it was sent', () => {
  send('a', 1);
  send('b', 2);
  expect(feedbackDraft(db)).toBeNull();
  expect(waitingFeedback(db).map(({ id }) => id)).toEqual(['a', 'b']);
  markSent(db, 'a', 12, 3);
  expect(waitingFeedback(db).map(({ id }) => id)).toEqual(['b']);
  expect(openFeedback(db)).toMatchObject([{ id: 'a', issue: 12 }]);
  expect(listFeedback(db).map(({ id, status }) => [id, status])).toEqual([
    ['b', 'confirmed'],
    ['a', 'sent'],
  ]);
});

it('cannot be changed any more once it was confirmed', () => {
  send('a', 1);
  keepSaid(db, { id: 'a', said: 'Something else', page: null }, 2);
  expect(waitingFeedback(db)).toMatchObject([{ said: 'said a' }]);
});

it('is asked about until the version is known, and tells it once', () => {
  send('a', 1);
  markSent(db, 'a', 12, 2);
  setProgress(db, 'a', { status: 'done', version: null });
  expect(openFeedback(db)).toHaveLength(1);
  expect(finishedNews(db)).toEqual([]);
  setProgress(db, 'a', { status: 'done', version: '1.0.2' });
  expect(openFeedback(db)).toEqual([]);
  expect(finishedNews(db)).toMatchObject([{ id: 'a', version: '1.0.2' }]);
  markTold(db, 'a');
  expect(finishedNews(db)).toEqual([]);
});

it('goes back to open when it was opened again', () => {
  send('a', 1);
  markSent(db, 'a', 12, 2);
  setProgress(db, 'a', { status: 'done', version: null });
  setProgress(db, 'a', { status: 'sent', version: null });
  expect(listFeedback(db)).toMatchObject([{ status: 'sent' }]);
});
