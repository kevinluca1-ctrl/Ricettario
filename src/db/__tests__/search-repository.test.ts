import { listRecipeTexts } from '../repositories/search';
import { createRecipe } from '../repositories/recipes';
import { runSeed } from '../seed';
import { createTestDb } from '../testing/testDb';
import type { AppDb } from '../types';
import { buildRecipeDoc, rankRecipes } from '@/features/search/recipeSearch';

describe('search texts', () => {
  let db: AppDb;
  beforeEach(async () => {
    db = await createTestDb();
    runSeed(db);
  });

  it('collects title, lines, labels in every language, notes and steps', () => {
    const id = createRecipe(db, {
      title: 'Culurgiones',
      cuisine: 'cuisine.italian',
      course: 'course.first_course',
      notes: 'Sunday dish',
      ingredients: [{ rawText: 'Patate', ingredientId: 'potato', quantity: 500, unit: 'g' }],
      steps: [{ text: 'Close each parcel like an ear of wheat.' }],
    });
    const [text] = listRecipeTexts(db);
    expect(text?.id).toBe(id);
    expect(text?.ingredients).toContain('Patate');
    expect(text?.labels).toEqual(expect.arrayContaining(['Italienisch', 'Italian']));
    expect(text?.labels).toEqual(expect.arrayContaining(['Primo']));
    expect(text?.notes).toBe('Sunday dish');
    expect(text?.steps).toContain('ear of wheat');
  });

  it('finds a recipe through the library name of a linked ingredient in another language', () => {
    createRecipe(db, {
      title: 'Soup',
      ingredients: [{ rawText: 'Patate', ingredientId: 'potato', quantity: 500, unit: 'g' }],
    });
    createRecipe(db, { title: 'Cake' });
    const docs = listRecipeTexts(db).map(buildRecipeDoc);
    expect(rankRecipes(docs, 'kartoffel')).toHaveLength(1);
    expect(rankRecipes(docs, 'potato')).toHaveLength(1);
  });
});
