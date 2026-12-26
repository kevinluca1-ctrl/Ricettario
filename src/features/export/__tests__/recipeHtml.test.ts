/** @jest-environment node */
import { escapeHtml, isHexColor, PAGE_SIZE, recipeToHtml, type PdfStyle } from '../recipeHtml';
import type { ExportLabels, RecipeExport } from '../recipeText';

const labels: ExportLabels = {
  servings: (n) => `${n} servings`,
  servingSize: (size) => `1 serving = ${size}`,
  minutes: (m) => `${m} min`,
  difficulty: 'Easy',
  spice: null,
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
const recipe: RecipeExport = {
  title: 'Mac & <Cheese>',
  servings: 4,
  totalMin: 30,
  origin: 'USA',
  alsoKnownAs: ['Mac and cheese'],
  diets: ['Vegetarian'],
  macros: { kcal: 500, proteinG: 20, carbsG: 60, fatG: 20 },
  lines: [
    { amount: '200 g', name: 'Macaroni', notes: ['dry'], groupLabel: 'Pasta' },
    { amount: null, name: 'Salt', notes: [], groupLabel: 'Pasta' },
  ],
  steps: [{ text: 'Boil "al dente".', temperatureC: null, durationSec: 480 }],
  tip: 'Add mustard.',
  goodToKnow: null,
  source: 'Grandma',
};
const style = (extra: Partial<PdfStyle> = {}): PdfStyle => ({
  theme: 'classic',
  accent: null,
  font: null,
  layout: 'print',
  ...extra,
});

describe('recipe as html', () => {
  it('escapes everything it writes', () => {
    const html = recipeToHtml(recipe, labels);
    expect(html).toContain('Mac &amp; &lt;Cheese&gt;');
    expect(html).toContain('Boil &quot;al dente&quot;.');
    expect(html).not.toContain('<Cheese>');
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe(
      '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;',
    );
  });

  it('writes the content in order, with a group heading once', () => {
    const html = recipeToHtml(recipe, labels);
    expect(html.indexOf('Ingredients')).toBeLessThan(html.indexOf('Method'));
    expect(html.match(/class="group"/g)).toHaveLength(1);
    expect(html).toContain('<span class="amount">200 g</span> Macaroni');
    expect(html).toContain('(8 min)');
    expect(html).toContain('Per portion: 500 kcal');
    expect(html).toContain('Source: Grandma');
  });

  it('has three themes and takes a colour and a font, ignoring a bad colour', () => {
    const classic = recipeToHtml(recipe, labels, style());
    const modern = recipeToHtml(recipe, labels, style({ theme: 'modern' }));
    expect(classic).not.toEqual(modern);
    expect(modern).toContain('#0b6e6e');
    expect(recipeToHtml(recipe, labels, style({ accent: '#112233' }))).toContain('color: #112233');
    expect(recipeToHtml(recipe, labels, style({ accent: 'red; x' }))).not.toContain('red; x');
    expect(recipeToHtml(recipe, labels, style({ font: 'sans' }))).toContain('Helvetica');
    expect(isHexColor('#a1B2c3')).toBe(true);
    expect(isHexColor('#abc')).toBe(false);
  });

  it('adds the cover photo with its credit, and no photo block without one', () => {
    const withPhoto = recipeToHtml(recipe, labels, style(), {
      dataUri: 'data:image/jpeg;base64,AAAA',
      credit: 'Jane Doe, CC BY-SA 4.0',
    });
    expect(withPhoto).toContain('<img src="data:image/jpeg;base64,AAAA"');
    expect(withPhoto).toContain('Jane Doe, CC BY-SA 4.0');
    expect(recipeToHtml(recipe, labels)).not.toContain('<img');
  });

  it('has a phone layout: one column, large text, narrow page', () => {
    const print = recipeToHtml(recipe, labels, style());
    const phone = recipeToHtml(recipe, labels, style({ layout: 'phone', theme: 'rustic' }));
    expect(print).toContain('column-count: 2');
    expect(phone).not.toContain('column-count');
    expect(phone).toContain('body { font-size: 14pt; }');
    expect(phone).toContain('#fbf6ee');
    // Printed pages stay white: a tinted one costs ink.
    expect(recipeToHtml(recipe, labels, style({ theme: 'rustic' }))).not.toContain('#fbf6ee');
    expect(PAGE_SIZE.phone.width).toBeLessThan(PAGE_SIZE.print.width);
  });

  it('puts the pictures of a step under that step, with their credit', () => {
    const steps = [{ text: 'One' }, { text: 'Two' }].map((step) => ({
      ...step,
      temperatureC: null,
      durationSec: null,
    }));
    const picture = { dataUri: 'data:image/jpeg;base64,BBBB', credit: 'AI <image>' };
    const html = recipeToHtml({ ...recipe, steps }, labels, style(), null, [[], [picture]]);
    expect(html).toContain('<li>One</li></ol></div><ol class="steps" start="2">');
    expect(html).toMatch(/<li>Two<div><figure><img src="data:image\/jpeg;base64,BBBB"/);
    expect(html).toContain('AI &lt;image&gt;');
  });

  it('puts three pictures of a step in one row and gives a wide one the full width', () => {
    const steps = [{ text: 'One', temperatureC: null, durationSec: null }];
    const picture = { dataUri: 'data:image/jpeg;base64,BBBB', credit: null };
    const page = (pictures: { dataUri: string; credit: null; wide?: boolean }[]) =>
      recipeToHtml({ ...recipe, steps }, labels, style(), null, [pictures]);
    expect(page([picture, picture, picture])).toContain('<div class="row3">');
    expect(page([{ ...picture, wide: true }])).toContain('<figure class="wide">');
  });

  it('has no em dash', () => {
    expect(recipeToHtml(recipe, labels)).not.toContain('\u2014');
  });
});
