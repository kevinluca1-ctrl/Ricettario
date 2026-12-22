/** @jest-environment node */
import { listPlaces, listThemes } from '@/db/repositories/atlas';
import { listIngredients } from '@/db/repositories/ingredients';
import { listTerms } from '@/db/repositories/terms';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { enrichmentSchema } from '@/features/import/ai/enrich';
import type { Catalog } from '@/features/import/mapDraft';

import {
  draftValues,
  emptyFields,
  enrichInputFor,
  enrichmentDraft,
  needsWriting,
} from '../fillWithAi';
import { emptyIngredient, toFormValues } from '../form';

let catalog: Catalog;
beforeAll(async () => {
  const db = await createTestDb();
  runSeed(db);
  catalog = {
    ingredients: listIngredients(db),
    terms: listTerms(db),
    places: listPlaces(db),
    themes: listThemes(db),
  };
});

const enrichment = enrichmentSchema.parse({
  cuisine: 'Italian',
  course: 'First course',
  difficulty: 'easy',
  prepMin: 10,
  cookMin: 15,
  localDishName: 'Spaghetti alla carbonara',
  origin: { placeName: 'Roma', countryCode: 'IT' },
  themes: [],
  tags: [],
});

const base = () => ({
  ...toFormValues(null, 'en'),
  title: 'Carbonara',
  steps: [
    {
      key: 's',
      text: 'Fry the guanciale.',
      temperature: '',
      minutes: '',
      timer: false,
      photos: [],
    },
  ],
});

describe('fill in details with AI', () => {
  it('lists the empty fields the AI may fill, never the title', () => {
    expect(emptyFields(base())).toEqual(
      expect.arrayContaining(['cuisine', 'course', 'difficulty', 'prepMin', 'cookMin']),
    );
    expect(emptyFields(base())).not.toContain('title');
    expect(emptyFields({ ...base(), cuisine: 'cuisine.italian' })).not.toContain('cuisine');
  });

  // Found on the phone: a finished recipe always said "1 detail is missing" (its description),
  // which the AI is never asked for.
  it('counts nothing as missing that the AI cannot answer or that is rightly empty', () => {
    const missing = emptyFields(base());
    expect(missing).not.toContain('description');
    expect(missing).not.toContain('themeIds');
    // Tiramisu is prepared, not cooked.
    expect(emptyFields({ ...base(), prepMin: '30' })).not.toContain('cookMin');
    expect(emptyFields({ ...base(), cookMin: '30' })).toContain('prepMin');
  });

  it('turns the enrich answer into values placed in the library, never the title', () => {
    const values = draftValues(enrichmentDraft(enrichment, 'en'), 'en', catalog);
    expect(values).toMatchObject({
      cuisine: 'cuisine.italian',
      course: 'course.first_course',
      difficulty: 'easy',
      prepMin: '10',
      cookMin: '15',
      dishLocalName: 'Spaghetti alla carbonara',
      origins: [{ placeId: 'it.lazio.roma', role: 'primary' }],
    });
    // It has no ingredients or method of its own, and no servings: none are suggested.
    for (const field of ['title', 'ingredients', 'steps', 'servings']) {
      expect(values).not.toHaveProperty(field);
    }
  });

  it('leaves out a word the library does not have', () => {
    const odd = enrichmentSchema.parse({ cuisine: 'Atlantean', course: 'Sideboard' });
    expect(draftValues(enrichmentDraft(odd, 'en'), 'en', catalog)).toEqual({});
  });

  it('writes when ingredients or steps are missing, and only describes otherwise', () => {
    expect(needsWriting(base())).toBe(true);
    const whole = {
      ...base(),
      ingredients: [{ ...emptyIngredient(), rawText: 'spaghetti' }],
    };
    expect(needsWriting(whole)).toBe(false);
    expect(
      enrichInputFor(whole, 'en', { themes: [], tags: [], cuisines: [], courses: [] }),
    ).toMatchObject({
      title: 'Carbonara',
      ingredients: ['spaghetti'],
      instructions: 'Fry the guanciale.',
      area: null,
      category: null,
    });
  });
});
