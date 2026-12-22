/** @jest-environment node */
import JSZip from 'jszip';
import pako from 'pako';

import {
  detectApp,
  durationMinutes,
  mealieToDraft,
  paprikaToDraft,
  readRecipeExport,
  servingsOf,
} from '../otherApps';

const PAPRIKA = {
  name: 'Lemon Cake',
  ingredients:
    'Batter:\n200 g flour\n3 eggs\n1 tsp baking powder\n\nIcing:\n100 g icing sugar\nzest of 1 lemon',
  directions: '1. Mix the dry things.\nBake at 180 °C for 40 minutes.\n\nLet it cool.',
  servings: 'Serves 8',
  prep_time: '15 min',
  cook_time: '1 hr 10 min',
  categories: ['Dessert', 'Baking'],
  source: "Anna's blog",
  source_url: 'https://example.com/lemon-cake',
  notes: 'Better the next day.',
  photo_data: 'AAAA',
};

const MEALIE = {
  name: 'Tomato Soup',
  description: 'Easy.',
  recipeServings: 4,
  prepTime: 'PT10M',
  performTime: '25 minutes',
  recipeIngredient: [
    {
      quantity: 2,
      unit: { name: 'tbsp' },
      food: { name: 'olive oil' },
      note: '',
      display: '2 tbsp olive oil',
    },
    { originalText: '800 g canned tomatoes', display: '800 g canned tomatoes' },
    'salt',
  ],
  recipeInstructions: [
    { text: 'Soften the onion.' },
    { text: 'Add the tomatoes and simmer for 20 minutes.' },
  ],
  recipeCategory: [{ name: 'Soup' }],
  tags: [{ name: 'Vegan' }],
  orgURL: 'https://example.com/soup',
  notes: [{ title: 'Tip', text: 'Add basil.' }],
};

describe('time and servings', () => {
  it('reads durations written many ways', () => {
    expect(durationMinutes('1 hr 10 min')).toBe(70);
    expect(durationMinutes('PT1H30M')).toBe(90);
    expect(durationMinutes('45 minutes')).toBe(45);
    expect(durationMinutes('1:30')).toBe(90);
    expect(durationMinutes('90')).toBe(90);
    expect(durationMinutes('2 Std. 15 Min.')).toBe(135);
    expect(durationMinutes('soon')).toBeNull();
    expect(durationMinutes('')).toBeNull();
  });
  it('reads servings', () => {
    expect(servingsOf('Serves 8')).toBe(8);
    expect(servingsOf('Makes 24 cookies')).toBe(24);
    expect(servingsOf(4)).toBe(4);
    expect(servingsOf('a few')).toBeNull();
  });
});

describe('Paprika', () => {
  const draft = paprikaToDraft(PAPRIKA)!;
  it('maps the fields', () => {
    expect(draft.title.value).toBe('Lemon Cake');
    expect(draft.servings.value).toBe(8);
    expect(draft.prepMin).toBe(15);
    expect(draft.cookMin).toBe(70);
    expect(draft.tags).toEqual(['Dessert', 'Baking']);
    expect(draft.source).toMatchObject({
      name: "Anna's blog",
      url: 'https://example.com/lemon-cake',
    });
    expect(draft.notes).toBe('Better the next day.');
  });
  it('splits ingredient lines, with group headings', () => {
    expect(draft.ingredients.map((i) => [i.groupLabel, i.quantity, i.unit, i.name])).toEqual([
      ['Batter', 200, 'g', 'flour'],
      ['Batter', 3, null, 'eggs'],
      ['Batter', 1, 'tsp', 'baking powder'],
      ['Icing', 100, 'g', 'icing sugar'],
      ['Icing', null, null, expect.stringContaining('lemon')],
    ]);
  });
  it('splits the method and finds time and temperature in a step', () => {
    expect(draft.steps.map((s) => s.text)).toEqual([
      'Mix the dry things.',
      'Bake at 180 °C for 40 minutes.',
      'Let it cool.',
    ]);
    expect(draft.steps[1]).toMatchObject({ durationMin: 40, temperatureC: 180 });
  });
  it('refuses a recipe without a name or content', () => {
    expect(paprikaToDraft({ ingredients: 'x' })).toBeNull();
    expect(paprikaToDraft({ name: 'Empty' })).toBeNull();
  });
});

describe('Mealie', () => {
  const draft = mealieToDraft(MEALIE)!;
  it('maps the fields', () => {
    expect(draft.title.value).toBe('Tomato Soup');
    expect(draft.servings.value).toBe(4);
    expect(draft.prepMin).toBe(10);
    expect(draft.cookMin).toBe(25);
    expect(draft.tags).toEqual(['Vegan', 'Soup']);
    expect(draft.source).toMatchObject({ name: 'Mealie', url: 'https://example.com/soup' });
    expect(draft.notes).toBe('Tip: Add basil.');
  });
  it('reads structured and plain ingredient lines', () => {
    expect(draft.ingredients.map((i) => [i.quantity, i.unit, i.name])).toEqual([
      [2, 'tbsp', 'olive oil'],
      [800, 'g', 'canned tomatoes'],
      [null, null, 'salt'],
    ]);
    expect(draft.steps[1]).toMatchObject({ durationMin: 20 });
  });
});

describe('reading an export file', () => {
  const gz = (value: unknown) => pako.gzip(JSON.stringify(value));

  it('detects the app', () => {
    expect(detectApp(PAPRIKA)).toBe('paprika');
    expect(detectApp(MEALIE)).toBe('mealie');
    expect(detectApp({ foo: 1 })).toBeNull();
    expect(detectApp('x')).toBeNull();
  });

  it('reads a .paprikarecipes file: a ZIP of gzipped JSON, counting what it cannot read', async () => {
    const zip = new JSZip();
    zip.file('Lemon Cake.paprikarecipe', gz(PAPRIKA));
    zip.file('Broken.paprikarecipe', new Uint8Array([0x1f, 0x8b, 1, 2, 3]));
    const result = await readRecipeExport(await zip.generateAsync({ type: 'uint8array' }));
    expect(result.drafts.map((d) => d.title.value)).toEqual(['Lemon Cake']);
    expect(result.skipped).toBe(1);
  });

  it('reads a Mealie ZIP, a JSON list and a single JSON file', async () => {
    const zip = new JSZip();
    zip.file('recipes/tomato-soup/tomato-soup.json', JSON.stringify(MEALIE));
    zip.file('recipes/tomato-soup/image.webp', new Uint8Array([1, 2, 3]));
    const fromZip = await readRecipeExport(await zip.generateAsync({ type: 'uint8array' }));
    expect(fromZip.drafts).toHaveLength(1);
    const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
    expect((await readRecipeExport(enc([MEALIE, PAPRIKA]))).drafts).toHaveLength(2);
    expect((await readRecipeExport(enc({ recipes: [MEALIE] }))).drafts).toHaveLength(1);
    expect((await readRecipeExport(enc(MEALIE))).drafts).toHaveLength(1);
  });

  it('says nothing was read for a file that is no recipe export', async () => {
    const result = await readRecipeExport(new TextEncoder().encode('hello'));
    expect(result.drafts).toEqual([]);
    expect(result.skipped).toBe(1);
  });
});
