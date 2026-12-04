import { trackerFor, type ChangeTracker } from '../changes';
import { listIngredients } from '../repositories/ingredients';
import { createRecipe, deleteRecipe, getRecipe, setFavorite } from '../repositories/recipes';
import { findOrCreateTerm, listTerms } from '../repositories/terms';
import { recipeIngredients } from '../schema/tables';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';

describe('change tracker', () => {
  let db: AppDb;
  let tracker: ChangeTracker;
  let recipeId: string;

  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
    tracker = trackerFor(db) as ChangeTracker;
    recipeId = createRecipe(db, {
      title: 'Culurgiones',
      ingredients: [{ rawText: '500 g potatoes' }],
    });
  });

  it('records the tables a read touched', () => {
    const { tables } = tracker.track(() => getRecipe(db, recipeId));
    expect(tables.has('recipes')).toBe(true);
    expect(tables.has('recipe_ingredients')).toBe(true);
    expect(tables.has('terms')).toBe(false);
  });

  it('marks a read stale only when one of its tables is written', () => {
    const read = tracker.track(() => getRecipe(db, recipeId));
    findOrCreateTerm(db, 'tag', 'Nonna pina', 'en');
    expect(tracker.isStale(read)).toBe(false);
    setFavorite(db, recipeId, true);
    expect(tracker.isStale(read)).toBe(true);
  });

  it('treats tables reached by a cascading delete as changed', () => {
    const ingredientsOnly = tracker.track(() =>
      db.select({ id: recipeIngredients.id }).from(recipeIngredients).all(),
    );
    expect([...ingredientsOnly.tables]).toEqual(['recipe_ingredients']);
    deleteRecipe(db, recipeId);
    expect(tracker.isStale(ingredientsOnly)).toBe(true);
  });

  it('shares cached reference data until its table changes', () => {
    const first = tracker.cached('terms', () => listTerms(db));
    expect(tracker.cached('terms', () => listTerms(db)).value).toBe(first.value);
    setFavorite(db, recipeId, true);
    expect(tracker.cached('terms', () => listTerms(db)).value).toBe(first.value);
    findOrCreateTerm(db, 'tag', 'Nonna pina', 'en');
    expect(tracker.cached('terms', () => listTerms(db)).value).not.toBe(first.value);
  });

  it('notifies listeners once per flush with every changed table', () => {
    const heard: string[][] = [];
    tracker.subscribe((changed) => heard.push([...changed].sort()));
    setFavorite(db, recipeId, false);
    findOrCreateTerm(db, 'tag', 'Nonna pina', 'en');
    tracker.flush();
    expect(heard).toEqual([['recipes', 'terms']]);
  });

  it('flushes on its own after writes outside a mutation', async () => {
    const listener = jest.fn();
    tracker.subscribe(listener);
    setFavorite(db, recipeId, true);
    await Promise.resolve();
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('ignores reads that happen outside tracking', () => {
    listIngredients(db);
    const read = tracker.track(() => 1);
    expect(read.tables.size).toBe(0);
  });
});
