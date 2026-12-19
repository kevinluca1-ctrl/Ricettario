/** @jest-environment node */
import { listPlaces, listThemes } from '@/db/repositories/atlas';
import { listTerms } from '@/db/repositories/terms';
import { runSeed } from '@/db/seed';
import { createTestDb } from '@/db/testing/testDb';
import { dishSuggestionSchema } from '@/features/import/ai/dish';

import { aiDishSuggestion } from '../aiDish';
import { mergeSuggestions, type FieldStates } from '../merge';
import type { SuggestibleValues } from '../candidates';

let catalog: Parameters<typeof aiDishSuggestion>[2];

beforeAll(async () => {
  const db = await createTestDb();
  runSeed(db);
  catalog = { terms: listTerms(db), places: listPlaces(db), themes: listThemes(db) };
});

const brulee = dishSuggestionSchema.parse({
  names: { de: 'Crème brûlée', en: 'Crème brûlée', it: 'Crème brûlée', local: 'Crème brûlée' },
  cuisine: 'French',
  course: 'Dessert',
  difficulty: 'medium',
  prepMin: 20,
  cookMin: 45,
  origin: { placeName: 'France', countryCode: 'FR' },
  themes: ['Not a theme of the app'],
  confidence: 'high',
});

describe('AI answer about an unknown dish as form suggestions', () => {
  it('fills only what the app can place', () => {
    const values = aiDishSuggestion(brulee, 'creme brulee', catalog, 'en');
    expect(values).toMatchObject({
      title: 'Crème brûlée',
      dishLocalName: '',
      cuisine: 'cuisine.french',
      course: 'course.dessert',
      difficulty: 'medium',
      prepMin: '20',
      cookMin: '45',
      themeIds: [],
    });
    expect(values.origins).toHaveLength(1);
    expect(values.origins?.[0]?.role).toBe('primary');
  });

  it('keeps the typed name when the AI gives none, and a local name that differs', () => {
    const dish = dishSuggestionSchema.parse({
      names: { local: 'Seadas' },
      cuisine: 'Klingon cuisine',
      origin: { placeName: 'Nowhere', countryCode: null },
    });
    const values = aiDishSuggestion(dish, ' seadas ', catalog, 'de');
    expect(values).toMatchObject({ title: 'seadas', dishLocalName: 'Seadas', cuisine: '' });
    expect(values.origins).toEqual([]);
  });

  it('never overwrites what the user typed when merged as a suggestion', () => {
    const typedFields = {
      title: { value: 'Mine' },
      dishLocalName: { value: '' },
      cuisine: { value: 'cuisine.italian' },
      course: { value: '' },
      difficulty: { value: null },
      prepMin: { value: '' },
      cookMin: { value: '' },
      origins: { value: [] },
      themeIds: { value: [] },
    } as FieldStates<SuggestibleValues>;
    const merged = mergeSuggestions(
      typedFields,
      aiDishSuggestion(brulee, 'x', catalog, 'en'),
      'ai',
    );
    expect(merged.cuisine).toEqual({ value: 'cuisine.italian' });
    expect(merged.course).toEqual({ value: 'course.dessert', suggestedBy: 'ai' });
  });
});
