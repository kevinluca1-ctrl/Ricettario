/** @jest-environment node */
import JSZip from 'jszip';

import { escapeXml, jpegSize, recipeToDocx } from '../recipeDocx';
import { DEFAULT_PDF_STYLE } from '../recipeHtml';
import type { ExportLabels, RecipeExport } from '../recipeText';

const labels: ExportLabels = {
  servings: (n) => `${n} servings`,
  servingSize: (size) => `1 serving = ${size}`,
  minutes: (m) => `${m} min`,
  difficulty: null,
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
  title: 'Mac & <Cheese>\u0007',
  servings: 4,
  totalMin: 30,
  origin: null,
  alsoKnownAs: [],
  diets: ['Vegetarian'],
  macros: null,
  lines: [{ amount: '200 g', name: 'Macaroni', notes: ['dry'], groupLabel: 'Pasta' }],
  steps: [{ text: 'Boil.\nDrain.', temperatureC: 180, durationSec: 480 }],
  tip: 'Mustard',
  goodToKnow: null,
  source: null,
};
// Start of image, a 640 x 480 frame header, padding.
const jpeg = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0, 4, 1, 2, 0xff, 0xc0, 0, 17, 8, 1, 224, 2, 128, 3, 0, 0, 0, 0, 0,
]);
const dataUri = `data:image/jpeg;base64,${Buffer.from(jpeg).toString('base64')}`;
const part = async (bytes: Uint8Array, name: string) =>
  (await JSZip.loadAsync(bytes)).file(name)?.async('string');

describe('recipe as a Word file', () => {
  it('escapes text and drops characters XML forbids', () => {
    expect(escapeXml('a & <b> "c"\u0007')).toBe('a &amp; &lt;b&gt; &quot;c&quot;');
  });

  it('reads the size of a JPEG and nothing else', () => {
    expect(jpegSize(jpeg)).toEqual({ width: 640, height: 480 });
    expect(jpegSize(new Uint8Array([1, 2, 3]))).toBeNull();
  });

  it('writes well-formed parts with the look, the cover and the content', async () => {
    const bytes = await recipeToDocx(
      recipe,
      labels,
      { ...DEFAULT_PDF_STYLE, theme: 'modern' },
      { dataUri, credit: 'Photo: A' },
    );
    const body = await part(bytes, 'word/document.xml');
    expect(body).toContain('Mac &amp; &lt;Cheese&gt;');
    expect(body).toContain('Vegetarian');
    expect(body).toContain('(180 °C, 8 min)');
    expect(body).toContain('Boil.</w:t><w:br/>');
    expect(body).toContain('rId_cover0');
    expect(await part(bytes, 'word/styles.xml')).toContain('0b6e6e');
    expect(await part(bytes, 'word/_rels/document.xml.rels')).toContain('media/cover0.jpg');
  });

  it('puts step pictures under their step, each with an id of its own', async () => {
    const photo = { dataUri, credit: null };
    const bytes = await recipeToDocx(recipe, labels, DEFAULT_PDF_STYLE, photo, [
      [photo, { dataUri, credit: 'AI image' }],
    ]);
    const body = (await part(bytes, 'word/document.xml')) ?? '';
    expect(body.indexOf('Boil.')).toBeLessThan(body.indexOf('rId_step0_0_0'));
    expect(body).toContain('AI image');
    expect([...body.matchAll(/docPr id="(\d+)"/g)].map((match) => match[1])).toEqual([
      '1',
      '2',
      '3',
    ]);
    const relations = await part(bytes, 'word/_rels/document.xml.rels');
    expect(relations).toContain('media/step0_0_1.jpg');
  });

  it('leaves a photo out that is not a JPEG', async () => {
    const bytes = await recipeToDocx(recipe, labels, DEFAULT_PDF_STYLE, {
      dataUri: 'data:image/jpeg;base64,AAAA',
      credit: null,
    });
    expect(await part(bytes, 'word/document.xml')).not.toContain('rId_cover0');
    expect(await part(bytes, 'word/_rels/document.xml.rels')).not.toContain('cover');
  });
});
