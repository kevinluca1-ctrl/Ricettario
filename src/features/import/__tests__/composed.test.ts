/** @jest-environment node */
import { checkProfile, type ProfileFood } from '@/features/diets/profileConflicts';

import { composedSchema } from '../ai/compose';
import { composedToDraft, composeRequestFor, coreTemperatureWarnings } from '../composed';

const catalog = { themes: [], tags: [], cuisines: [], courses: [], appliances: [] };
const recipe = composedSchema.parse({
  localDishName: 'Pollo al forno',
  ingredientGroups: [
    { label: 'For the sauce', items: [{ name: 'tomato', quantity: 400, unit: 'g' }] },
    { label: null, items: [{ name: 'chicken', quantity: 1 }, { name: 'salt' }] },
  ],
  steps: [{ text: 'Roast until the core is 65 °C.', temperatureC: 200, durationMin: 40 }],
});
const draft = composedToDraft(recipe, {
  title: ' Roast chicken ',
  servings: 3,
  language: 'en',
  sourceName: 'AI draft',
});

describe('a recipe the AI wrote, as a draft', () => {
  it('keeps the groups, with lines without a group first', () => {
    expect(draft.ingredients.map((row) => [row.name, row.groupLabel])).toEqual([
      ['chicken', null],
      ['salt', null],
      ['tomato', 'For the sauce'],
    ]);
    expect(draft.ingredients[2]?.rawText).toBe('400 g tomato');
    expect(draft).toMatchObject({
      title: { value: 'Roast chicken' },
      servings: { value: 3, confidence: 'high' },
      source: { kind: 'ai', name: 'AI draft' },
      localDishName: 'Pollo al forno',
      uncertainties: [],
    });
  });

  it('warns about a core temperature below the food-safety table', () => {
    expect(coreTemperatureWarnings(draft)).toEqual([{ step: 1, stated: 65, min: 74 }]);
    const safe = { ...draft, steps: draft.steps.map((s) => ({ ...s, text: 'Core 76 °C.' })) };
    expect(coreTemperatureWarnings(safe)).toEqual([]);
  });

  it('cuts the request to what the function accepts and leaves the profile out on request', () => {
    const input = {
      name: `  ${'x'.repeat(200)}`,
      wishes: { servings: 4, maxMinutes: null, wish: 'y'.repeat(400), useProfile: false },
      profile: { diets: ['Vegan'], without: ['Milk'] },
      given: { ingredients: ['', 'flour'], steps: ['z'.repeat(2000)] },
      language: 'en' as const,
      catalog,
    };
    const request = composeRequestFor(input);
    expect(request.name).toHaveLength(120);
    expect(request.wish).toHaveLength(300);
    expect(request.given.ingredients).toEqual(['flour']);
    expect(request.given.steps[0]).toHaveLength(1000);
    expect(request.diets).toEqual([]);
    expect(
      composeRequestFor({ ...input, wishes: { ...input.wishes, useProfile: true } }),
    ).toMatchObject({ diets: ['Vegan'], without: ['Milk'] });
  });
});

describe('checking a draft against the diet profile', () => {
  const foods = new Map<string, ProfileFood>([
    ['milk', { id: 'milk', dietFlags: ['dairy'], allergens: ['milk'], isSeeded: true }],
    ['rice', { id: 'rice', dietFlags: [], allergens: [], isSeeded: true }],
    ['own', { id: 'own', dietFlags: [], allergens: [], isSeeded: false }],
  ]);
  const lines = [
    { ingredientId: 'milk', rawText: 'Milk' },
    { ingredientId: 'rice', rawText: 'Rice' },
    { ingredientId: null, rawText: 'Secret sauce' },
    { ingredientId: 'own', rawText: 'My own paste' },
  ];

  it('names what breaks it and what it cannot judge', () => {
    expect(checkProfile(lines, foods, { excludedFlags: [], avoid: ['milk'] })).toEqual({
      conflicts: ['Milk'],
      unchecked: ['Secret sauce', 'My own paste'],
    });
    expect(checkProfile(lines, foods, { excludedFlags: ['dairy'], avoid: [] }).conflicts).toEqual([
      'Milk',
    ]);
  });

  it('says nothing without a profile', () => {
    expect(checkProfile(lines, foods, { excludedFlags: [], avoid: [] })).toEqual({
      conflicts: [],
      unchecked: [],
    });
  });
});
