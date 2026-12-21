/** @jest-environment node */
import { listPlaces, listThemes } from '@/db/repositories/atlas';
import { listIngredients } from '@/db/repositories/ingredients';
import { listTerms } from '@/db/repositories/terms';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { enrichmentSchema } from '@/features/import/ai/enrich';
import type { Catalog } from '@/features/import/mapDraft';

import { emptyFields, enrichInputFor, fillGaps } from '../fillWithAi';
import { toFormValues } from '../form';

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

  it('fills empty fields as suggestions placed in the library, and says which', () => {
    const { values, suggested } = fillGaps(base(), enrichment, 'en', catalog);
    expect(values.cuisine).toBe('cuisine.italian');
    expect(values.course).toBe('course.first_course');
    expect(values.difficulty).toBe('easy');
    expect(values.prepMin).toBe('10');
    expect(values.cookMin).toBe('15');
    expect(values.dishLocalName).toBe('Spaghetti alla carbonara');
    expect(suggested).toMatchObject({ cuisine: 'ai', course: 'ai', prepMin: 'ai' });
    expect(suggested.title).toBeUndefined();
  });

  it('never changes a field that already has a value', () => {
    const own = { ...base(), cuisine: 'cuisine.german', prepMin: '45' };
    const { values, suggested } = fillGaps(own, enrichment, 'en', catalog);
    expect(values.cuisine).toBe('cuisine.german');
    expect(values.prepMin).toBe('45');
    expect(suggested.cuisine).toBeUndefined();
    expect(suggested.prepMin).toBeUndefined();
    expect(values.course).toBe('course.first_course');
  });

  it('leaves a field empty when the library has no such word, and keeps steps untouched', () => {
    const odd = enrichmentSchema.parse({
      cuisine: 'Atlantean',
      course: 'Sideboard',
      tags: [],
      themes: [],
    });
    const { values, suggested } = fillGaps(base(), odd, 'en', catalog);
    expect(values.cuisine).toBe('');
    expect(suggested.cuisine).toBeUndefined();
    expect(values.steps).toEqual(base().steps);
  });

  it('tells the model the title, ingredient names and the start of the method', () => {
    const input = enrichInputFor(
      base(),
      'en',
      { themes: [], tags: [], cuisines: [], courses: [] },
      ['spaghetti'],
    );
    expect(input).toMatchObject({
      title: 'Carbonara',
      ingredients: ['spaghetti'],
      instructions: 'Fry the guanciale.',
      area: null,
      category: null,
    });
  });
});
