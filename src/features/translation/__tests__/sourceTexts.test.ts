/** @jest-environment node */
import { createRecipe, getRecipe } from '@/db/repositories/recipes';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { recipeInputSchema, type RecipeInputDraft } from '@/features/recipes/schema';

import { startValues, textsFromSource } from '../sourceTexts';

async function lay(original: RecipeInputDraft, source: RecipeInputDraft) {
  const db = await createTestDb();
  runSeed(db);
  const detail = getRecipe(db, createRecipe(db, original));
  if (!detail) throw new Error('no recipe');
  return textsFromSource(detail, recipeInputSchema.parse(source));
}
const line = (rawText: string, ingredientId: string | null = null) => ({ rawText, ingredientId });

describe('words of a source beside the original', () => {
  it('pairs the same food whatever its place, and what is left in order', async () => {
    const texts = await lay(
      {
        title: 'Tomatensuppe',
        ingredients: [line('Tomaten', 'tomato'), line('Mondwurzel'), line('Salz', 'salt')],
      },
      {
        title: 'Zuppa di pomodoro',
        ingredients: [line('sale', 'salt'), line('radice di luna'), line('pomodori', 'tomato')],
      },
    );
    expect(texts).toEqual({
      Tomatensuppe: 'Zuppa di pomodoro',
      Tomaten: 'pomodori',
      Salz: 'sale',
      Mondwurzel: 'radice di luna',
    });
  });

  it('never pairs two different foods', async () => {
    const texts = await lay(
      { title: 'A', ingredients: [line('Tomaten', 'tomato')] },
      { title: 'B', ingredients: [line('sale', 'salt')] },
    );
    expect(texts).toEqual({ A: 'B' });
  });

  it('takes a step only with the same numbers, and none when the steps are split up otherwise', async () => {
    const steps = [{ text: '1,5 l Wasser kochen.' }, { text: '10 Minuten garen.' }];
    const same = await lay(
      { title: 'A', steps },
      { title: 'B', steps: [{ text: 'Boil 1.5 l water.' }, { text: 'Cook for 12 minutes.' }] },
    );
    expect(same).toEqual({ A: 'B', '1,5 l Wasser kochen.': 'Boil 1.5 l water.' });
    const other = await lay({ title: 'A', steps }, { title: 'B', steps: [{ text: 'Cook.' }] });
    expect(other).toEqual({ A: 'B' });
  });

  it('replaces what the AI wrote, but never what the user wrote', () => {
    const source = { a: 'source', b: 'source' };
    const texts = { a: 'before' };
    expect(startValues({}, { texts, fromAi: true }, source)).toEqual(source);
    expect(startValues({}, { texts, fromAi: false }, source)).toEqual({ a: 'before', b: 'source' });
    // The name of the ingredient list replaces a guess of the AI, never a word of the user.
    expect(startValues({ a: 'known' }, { texts, fromAi: true }, {})).toEqual({ a: 'known' });
    expect(startValues({ a: 'known' }, { texts, fromAi: false }, {})).toEqual({ a: 'before' });
  });
});
