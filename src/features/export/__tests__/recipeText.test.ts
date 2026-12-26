/** @jest-environment node */
import { recipeToText, shoppingToText, type ExportLabels, type RecipeExport } from '../recipeText';

const labels: ExportLabels = {
  servings: (n) => `${n} servings`,
  servingSize: (size) => `1 serving = ${size}`,
  minutes: (m) => `${m} min`,
  difficulty: 'Easy',
  spice: 'Spice 3 of 5 (Hot)',
  ingredients: 'Ingredients',
  method: 'Method',
  tip: 'Tip',
  goodToKnow: 'Good to know',
  createdWith: 'Made with Ricettario',
  sharedBy: (name: string) => `Shared by ${name}`,
  perPortion: 'Per portion',
  kcal: 'kcal',
  protein: 'protein',
  carbs: 'carbs',
  fat: 'fat',
  source: 'Source',
  alsoKnownAs: 'Also known as',
  optional: 'optional',
  shoppingTitle: 'Shopping list',
};
const base: RecipeExport = {
  title: 'Carbonara',
  servings: 4,
  totalMin: 25,
  origin: 'Rome, Italy',
  alsoKnownAs: [],
  diets: [],
  macros: null,
  lines: [
    { amount: '400 g', name: 'Spaghetti', notes: [], groupLabel: null },
    { amount: null, name: 'Pepper', notes: ['freshly ground'], groupLabel: null },
  ],
  steps: [
    { text: 'Boil the pasta.', temperatureC: null, durationSec: 600 },
    { text: 'Bake.', temperatureC: 180, durationSec: null },
  ],
  tip: null,
  goodToKnow: null,
  source: null,
};

describe('recipe as text', () => {
  it('follows the template: title, facts, ingredients, numbered steps, footer', () => {
    expect(recipeToText(base, labels)).toBe(
      [
        '*🍽 Carbonara*',
        '_4 servings · 25 min · Easy · Spice 3 of 5 (Hot)_',
        '_Rome, Italy_',
        '',
        '*Ingredients*',
        '• 400 g Spaghetti',
        '• Pepper (freshly ground)',
        '',
        '*Method*',
        '1. Boil the pasta. (10 min)',
        '2. Bake. (180 °C)',
        '',
        '_Made with Ricettario_',
      ].join('\n'),
    );
  });

  it('adds the optional blocks only when given', () => {
    const text = recipeToText(
      {
        ...base,
        alsoKnownAs: ['Pasta alla carbonara'],
        diets: ['Vegetarian'],
        macros: { kcal: 612.4, proteinG: 24.2, carbsG: 70.1, fatG: 25.9 },
        tip: 'Use the heat of the pasta.',
        source: 'Nonna, 1998',
      },
      labels,
    );
    expect(text).toContain('_Also known as: Pasta alla carbonara_');
    expect(text).toContain('_Per portion: 612 kcal · 24 g protein · 70 g carbs · 26 g fat_');
    expect(text).toContain('💡 Tip: Use the heat of the pasta.');
    expect(text).toContain('_Source: Nonna, 1998_');
  });

  it('writes group headings once and has no em dash', () => {
    const text = recipeToText(
      {
        ...base,
        lines: [
          { amount: '1', name: 'Egg', notes: [], groupLabel: 'Sauce' },
          { amount: '2', name: 'Yolk', notes: [], groupLabel: 'Sauce' },
          { amount: '3', name: 'Salt', notes: [], groupLabel: null },
        ],
      },
      labels,
    );
    expect(text.match(/_Sauce_/g)).toHaveLength(1);
    expect(text).not.toContain('\u2014');
  });

  it('leaves out the time and steps when there are none', () => {
    const text = recipeToText({ ...base, totalMin: null, steps: [] }, labels);
    expect(text).toContain('_4 servings · Easy · Spice 3 of 5 (Hot)_');
    expect(text).not.toContain('*Method*');
  });

  it('writes a shopping list', () => {
    expect(
      shoppingToText(
        [
          { amount: '200 g', name: 'Flour' },
          { amount: null, name: 'Milk' },
        ],
        labels,
      ),
    ).toBe(
      ['*🛒 Shopping list*', '• 200 g Flour', '• Milk', '', '_Made with Ricettario_'].join('\n'),
    );
  });
});
