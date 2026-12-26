/** @jest-environment node */
import { listIngredients } from '@/db/repositories/ingredients';
import { listOwnFoods, listUnnamed, saveAiNames, updateOwnFood } from '@/db/repositories/ownFoods';
import { getRecipeNutritionInputs } from '@/db/repositories/nutrition';
import {
  createRecipe,
  getRecipe,
  listRecipes,
  toRecipeInput,
  updateRecipe,
} from '@/db/repositories/recipes';
import { listRecipeTexts } from '@/db/repositories/search';
import { learnSpelling } from '@/db/repositories/spellings';
import { findOrCreateTerm } from '@/db/repositories/terms';
import {
  deleteTranslation,
  listTranslations,
  saveTranslation,
  setOriginalLanguage,
} from '@/db/repositories/translations';
import { createVariant } from '@/db/repositories/variants';
import { dishTextFor, saveLearnCard } from '@/db/repositories/discover';
import { recipeIngredients } from '@/db/schema/tables';
import { runSeed } from '@/db/seed';
import { moveToTrash } from '@/db/repositories/trash';
import { createTestDb } from '@/db/testing/testDb';
import type { AppDb } from '@/db/types';
import { ownFoodName } from '@/features/ingredients/ownFoods';

import { nameBatches } from '../nameBatches';
import {
  ingredientGlossary,
  ingredientLines,
  knownTexts,
  missingTexts,
  recipeTexts,
  translateDetail,
} from '../recipeTexts';
import { availableLanguages } from '../useRecipeView';

let db: AppDb;
beforeEach(async () => {
  db = await createTestDb();
  runSeed(db);
});

const SOUP = {
  title: 'Bärlauchsuppe',
  notes: 'Heiß servieren.',
  goodToKnow: 'Ein Frühlingsgericht.',
  ingredients: [
    { rawText: 'Tomate', ingredientId: 'tomato', quantity: 3, unit: 'pc' as const },
    { rawText: 'Mirabolix', quantity: 100, unit: 'g' as const, groupLabel: 'Suppe' },
  ],
  steps: [{ text: '20 Minuten kochen.', durationSec: 1200 }],
};
const soup = () => createRecipe(db, SOUP, { languageOriginal: 'de' });

describe('a recipe in other languages', () => {
  it('lists every text once in reading order, without numbers of its own', () => {
    expect(recipeTexts(getRecipe(db, soup())!).map((item) => item.text)).toEqual([
      'Bärlauchsuppe',
      'Suppe',
      'Tomate',
      'Mirabolix',
      '20 Minuten kochen.',
      'Heiß servieren.',
      'Ein Frühlingsgericht.',
    ]);
  });

  it('keeps the original and shows the translation beside it', () => {
    const id = soup();
    const original = getRecipe(db, id)!;
    saveTranslation(db, id, 'en', {
      texts: { Bärlauchsuppe: 'Wild garlic soup', Tomate: 'Tomato', Mirabolix: ' ' },
      fromAi: true,
    });
    expect(getRecipe(db, id)).toEqual(original);
    const [row] = listTranslations(db, id);
    const shown = translateDetail(original, row!.texts);
    expect(shown.recipe.title).toBe('Wild garlic soup');
    expect(shown.ingredients[0]).toMatchObject({ rawText: 'Tomato', quantity: 3, unit: 'pc' });
    // Not translated yet: the original word, counted as missing.
    expect(shown.ingredients[1]?.rawText).toBe('Mirabolix');
    expect(missingTexts(original, row!.texts)).toHaveLength(5);
    expect(availableLanguages(original, listTranslations(db, id))).toEqual([
      { language: 'en', missing: 5, fromAi: true },
    ]);
  });

  it('misses only the changed text after an edit, and lists follow the title', () => {
    const id = soup();
    const all = Object.fromEntries(
      recipeTexts(getRecipe(db, id)!).map((item) => [item.text, `EN ${item.text}`]),
    );
    saveTranslation(db, id, 'en', { texts: all, fromAi: false });
    expect(listRecipes(db, {}, { language: 'en', first: 'translated' })[0]?.title).toBe(
      'EN Bärlauchsuppe',
    );
    expect(listRecipes(db, {}, { language: 'it', first: 'translated' })[0]?.title).toBe(
      'Bärlauchsuppe',
    );
    expect(listRecipes(db)[0]?.title).toBe('Bärlauchsuppe');

    updateRecipe(db, id, { ...toRecipeInput(getRecipe(db, id)!), title: 'Neue Suppe' });
    const row = listTranslations(db, id)[0]!;
    expect(missingTexts(getRecipe(db, id)!, row.texts).map((item) => item.text)).toEqual([
      'Neue Suppe',
    ]);
    expect(listRecipes(db, {}, { language: 'en', first: 'translated' })[0]?.title).toBe(
      'Neue Suppe',
    );
  });

  it('is found by its translated words and copied into a variant', () => {
    const id = soup();
    saveTranslation(db, id, 'en', {
      texts: { Bärlauchsuppe: 'Wild garlic soup', 'Heiß servieren.': 'Serve hot.' },
      fromAi: true,
    });
    const text = listRecipeTexts(db).find((row) => row.id === id)!;
    expect(text.titles).toContain('Wild garlic soup');
    expect(text.notes).toContain('Serve hot.');
    const variant = createVariant(db, id, {
      variantType: 'personal',
      title: 'Meine Suppe',
      variantSummary: null,
    });
    expect(listTranslations(db, variant)[0]).toMatchObject({ language: 'en', title: null });
  });

  it('can be deleted, and a translation into the original language is never offered', () => {
    const id = soup();
    saveTranslation(db, id, 'en', { texts: { Bärlauchsuppe: 'Soup' }, fromAi: true });
    setOriginalLanguage(db, id, 'en');
    expect(availableLanguages(getRecipe(db, id)!, listTranslations(db, id))).toEqual([]);
    expect(listRecipes(db, {}, { language: 'en', first: 'translated' })[0]?.title).toBe(
      'Bärlauchsuppe',
    );
    deleteTranslation(db, id, 'en');
    expect(listTranslations(db, id)).toEqual([]);
  });

  it('takes names of linked ingredients from the list, only where the line is that name', () => {
    const id = createRecipe(
      db,
      {
        title: 'X',
        ingredients: [
          { rawText: 'tomato', ingredientId: 'tomato' },
          { rawText: 'my best tomatoes', ingredientId: 'tomato' },
        ],
      },
      { languageOriginal: 'en' },
    );
    const foods = new Map(listIngredients(db).map((food) => [food.id, food]));
    const detail = getRecipe(db, id)!;
    expect(knownTexts(detail, foods, 'it')).toEqual({ tomato: 'pomodoro' });
    expect(knownTexts(detail, foods, 'de')).toEqual({ tomato: 'Tomate' });
  });

  // GitHub issue 12: "zucchero a velo" became "sugar dusting" in English.
  it('knows a name nobody linked, and tells the AI the names inside longer lines', () => {
    const id = createRecipe(
      db,
      {
        title: 'Canestrelli',
        ingredients: [
          { rawText: 'zucchero a velo' },
          { rawText: 'zucchero a velo per spolverare' },
          { rawText: 'burro freddo', ingredientId: 'butter' },
          { rawText: 'polvere di stelle' },
        ],
      },
      { languageOriginal: 'it' },
    );
    // A line written by an older app version: no link to a food.
    db.update(recipeIngredients).set({ ingredientId: null }).run();
    const foods = new Map(listIngredients(db).map((food) => [food.id, food]));
    const detail = getRecipe(db, id)!;
    expect(knownTexts(detail, foods, 'en')).toEqual({ 'zucchero a velo': 'powdered sugar' });
    const lines = ingredientLines(detail);
    expect(ingredientGlossary(lines, foods, 'it', 'en')).toEqual([
      { from: 'zucchero a velo', to: 'powdered sugar' },
      { from: 'burro', to: 'butter' },
    ]);
    // Nobody knows which language it is written in: no guessing.
    expect(ingredientGlossary(lines, foods, null, 'en')).toEqual([]);
  });
});

describe('ingredients the list does not have', () => {
  it('adds a food for a plain name only', () => {
    expect(ownFoodName(' wild  garlic ')).toBe('Wild garlic');
    expect(ownFoodName('Crème entrée')).toBe('Crème entrée');
    for (const text of [
      'Salz und Pfeffer',
      '2 große Eier',
      'Käse (gerieben)',
      'a very long remark about something',
      'x',
    ]) {
      expect(ownFoodName(text)).toBeNull();
    }
  });

  it('adds it once, in the language of the recipe, and links every line', () => {
    const first = getRecipe(db, soup())!.ingredients[1]?.ingredientId;
    const second = getRecipe(db, soup())!.ingredients[1]?.ingredientId;
    expect(first).toMatch(/^own\./);
    expect(second).toBe(first);
    expect(listOwnFoods(db)).toMatchObject([
      { names: { de: 'Mirabolix' }, category: 'other', recipes: 2 },
    ]);
  });

  it('links plurals and learnt spellings instead of adding a second food', () => {
    learnSpelling(db, 'Paradeiser', 'tomato');
    const id = createRecipe(
      db,
      {
        title: 'Salat',
        ingredients: [
          { rawText: 'Tomaten' },
          { rawText: 'Paradeiser' },
          // Recognised only in part: stays text, no guess and no new food.
          { rawText: 'Rispentomaten' },
        ],
      },
      { languageOriginal: 'de' },
    );
    expect(getRecipe(db, id)!.ingredients.map((row) => row.ingredientId)).toEqual([
      'tomato',
      'tomato',
      null,
    ]);
    expect(listOwnFoods(db)).toEqual([]);
  });

  it('never claims to know what is in it', () => {
    const inputs = getRecipeNutritionInputs(db, soup());
    expect(inputs[0]?.dietFlags).not.toBeNull();
    expect(inputs[1]).toMatchObject({ dietFlags: null, allergens: null, nutrition: null });
  });

  it('gets AI names for empty languages only, together with own tags', () => {
    soup();
    const tag = findOrCreateTerm(db, 'tag', 'Omas Küche', 'de');
    const unnamed = listUnnamed(db);
    expect(unnamed.map((item) => [item.kind, item.source, item.missing])).toEqual([
      ['ingredient', 'Mirabolix', ['en', 'it']],
      ['term', 'Omas Küche', ['en', 'it']],
    ]);
    const batches = nameBatches(unnamed, new Set([`term:${tag}:it`]));
    expect(batches.map((batch) => [batch.to, batch.items.length])).toEqual([
      ['en', 2],
      ['it', 1],
    ]);

    const food = unnamed[0]!;
    saveAiNames(db, 'en', [{ ...food, name: 'magic leek' }]);
    saveAiNames(db, 'en', [{ ...food, name: 'other' }]);
    saveAiNames(db, 'de', [{ ...food, name: 'Falsch' }]);
    expect(listOwnFoods(db)[0]).toMatchObject({
      names: { de: 'Mirabolix', en: 'Magic leek' },
      aiNames: ['en'],
    });

    updateOwnFood(db, food.id, {
      names: { de: 'Mirabolix', en: 'Wizard leek', it: 'porro magico' },
      category: 'vegetable',
    });
    expect(listOwnFoods(db)[0]).toMatchObject({
      names: { en: 'Wizard leek', it: 'Porro magico' },
      aiNames: [],
      category: 'vegetable',
    });
  });

  it('keeps the recipe line when the ingredient is deleted', () => {
    const id = soup();
    moveToTrash(db, 'food', [listOwnFoods(db)[0]!.id]);
    expect(getRecipe(db, id)!.ingredients[1]).toMatchObject({
      ingredientId: null,
      rawText: 'Mirabolix',
    });
  });
});

it('finds a text saved about a dish in Discover for a recipe with one of its names', () => {
  saveLearnCard(db, {
    id: 'dish:carbonara:en',
    text: 'A dish from Rome.',
    sources: 'A cookbook',
    reviewed: true,
    fromAi: false,
  });
  expect(dishTextFor(db, ['spaghetti alla carbonara', null], 'en')).toBe(
    'A dish from Rome.\n\nA cookbook',
  );
  expect(dishTextFor(db, ['Lasagne'], 'en')).toBe('');
  expect(dishTextFor(db, ['Carbonara'], 'de')).toBe('');
});
