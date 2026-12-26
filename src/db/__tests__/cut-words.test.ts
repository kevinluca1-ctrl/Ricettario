/** @jest-environment node */
import { eq } from 'drizzle-orm';

import { createRecipe, getRecipe } from '../repositories/recipes';
import { listTranslations, saveTranslation } from '../repositories/translations';
import { appMeta, recipes } from '../schema/tables';
import { runSeed, SEED_VERSION } from '../seed';
import { restoreCutWord } from '../seed/cutWords';
import { createTestDb } from '../testing/testDb';

describe('restoreCutWord', () => {
  it.each([
    ['juic', 'en', 'juice'],
    ['whol', 'en', 'whole'],
    ['larg', 'en', 'large'],
    ['tritat', 'it', 'tritate'],
    ['inter', 'it', 'intere'],
    ['finement', 'it', 'finemente'],
  ])('%s (%s) -> %s', (cut, language, whole) => {
    expect(restoreCutWord(cut, language)).toBe(whole);
  });

  it.each([
    ['chopped', 'en'],
    ['small', 'en'],
    ['grandi', 'it'],
    ['yogurt', 'it'],
    // Only the languages the old rule damaged.
    ['juic', 'de'],
    ['gehackt', 'de'],
  ])('leaves %s (%s) alone', (word, language) => {
    expect(restoreCutWord(word, language)).toBe(word);
  });
});

it('gives saved recipes their letters back when the app is updated', async () => {
  const db = await createTestDb();
  runSeed(db);
  const id = createRecipe(
    db,
    {
      title: 'Lemon cake',
      ingredients: [
        { rawText: 'Lemon', preparation: 'juic, finely grated' },
        { rawText: 'Eggs', preparation: 'larg' },
        { rawText: 'Flour', preparation: 'sifted' },
      ],
    },
    { languageOriginal: 'en' },
  );
  const juice = 'juic, finely grated';
  saveTranslation(db, id, 'it', { texts: { [juice]: 'succo', larg: 'grand' }, fromAi: true });
  const changedAt = getRecipe(db, id)?.recipe.updatedAt;

  db.update(appMeta)
    .set({ value: String(SEED_VERSION - 1) })
    .where(eq(appMeta.key, 'seed_version'))
    .run();
  runSeed(db);

  expect(getRecipe(db, id)?.ingredients.map((row) => row.preparation)).toEqual([
    'juice, finely grated',
    'large',
    'sifted',
  ]);
  // The translation still finds its words, and is repaired in its own language.
  expect(listTranslations(db, id)[0]?.texts).toEqual({
    'juice, finely grated': 'succo',
    large: 'grande',
  });
  expect(db.select().from(recipes).where(eq(recipes.id, id)).get()?.updatedAt).toBe(changedAt);
});
