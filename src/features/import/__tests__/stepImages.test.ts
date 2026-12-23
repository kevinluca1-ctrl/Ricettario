/** @jest-environment node */
import { readFileSync } from 'fs';
import { join } from 'path';

import { photosInImage, stepPictures } from '../coverPhoto';
import { parseDraft } from '../draft';
import { withStepImages } from '../stepImages';
import { importFromUrl } from '../urlImport';

const tiramisu = readFileSync(join(__dirname, 'fixtures', 'giallozafferano-tiramisu.html'), 'utf8');
const BASE = 'https://ricette.giallozafferano.it';

function draftOf(texts: string[], imageUrls: string[] = []) {
  const result = parseDraft({
    title: { value: 'Test' },
    language: 'en',
    steps: texts.map((text) => ({ text, imageUrls })),
    source: { kind: 'url', url: 'https://blog.example/r/cake' },
  });
  if (!result.ok) throw new Error(result.error);
  return result.draft;
}
const urls = (texts: string[], html: string) =>
  withStepImages(draftOf(texts), html, 'https://blog.example/r/cake').steps.map(
    (step) => step.imageUrls,
  );

describe('step photos read from the page', () => {
  // Found on the phone (2026-12-22): this recipe came without any of its step photos.
  it('finds the photos GialloZafferano leaves out of its recipe data', async () => {
    const result = await importFromUrl(
      `${BASE}/Tiramisu.html`,
      { quantityRange: (line) => line },
      { fetch: async () => new Response(tiramisu, { headers: { 'content-type': 'text/html' } }) },
    );
    if (!result.ok) throw new Error(result.error);
    const { draft } = result.envelope;
    expect(draft.steps.map((step) => step.imageUrls)).toEqual([
      [`${BASE}/images/ricette/237/23742/23742_tiramisu_strip_1-3.jpg`],
      [
        `${BASE}/images/ricette/237/23742/tiramisu_16.jpg`,
        `${BASE}/images/ricette/237/23742/tiramisu_17.jpg`,
      ],
      [],
      [],
    ]);
    expect(stepPictures(draft).map((picture) => picture.photos)).toEqual([3, 1, 1]);
    // The numbers that point to the photos go, real amounts stay.
    expect(draft.steps.map((step) => step.text)).toEqual([
      'Aggiungete lo zucchero (100 g) e lavorate con le fruste sino a che sarà spumoso.',
      'Stendete la crema rimasta e livellate la superficie.',
      'Spolverizzate con il cacao e lasciate rassodare.',
      'Servire.',
    ]);
  });

  it('reads late loaded images and prefers the real address', () => {
    expect(
      urls(
        ['Whisk the eggs with sugar.', 'Fold in the flour gently.'],
        `<ol><li><p>Whisk the eggs with sugar.</p>
           <img src="data:image/gif;base64,R0" data-lazy-src="/a.jpg?w=1&amp;h=2"><noscript><img src="/a-small.jpg"></noscript>
         <li>Fold in the <b>flour</b> gently.<img srcset="/b-300.jpg 300w, /b-900.jpg 900w"></ol>`,
      ),
    ).toEqual([['https://blog.example/a.jpg?w=1&h=2'], ['https://blog.example/b-900.jpg']]);
  });

  it('takes no icons, no image shared by steps and none from a block with other text', () => {
    const steps = ['Whisk the eggs with sugar.', 'Fold in the flour gently.'];
    expect(
      urls(
        steps,
        `<div><img src="/hero.jpg"><p>${'A long story about grandmother. '.repeat(5)}</p>
          <div><p>${steps[0]}</p><img src="/line.jpg"><img src="/star.png" width="24" height="24"></div>
          <div><p>${steps[1]}</p><img src="/line.jpg"><img src="/i.svg"></div></div>`,
      ),
    ).toEqual([[], []]);
  });

  it('keeps the photos the recipe data names, and copes with broken pages', () => {
    const named = draftOf(['Whisk the eggs with sugar.'], ['https://cdn.example.com/1.jpg']);
    const page = '<div><p>Whisk the eggs with sugar.</p><img src="/other.jpg"></div>';
    expect(withStepImages(named, page, 'https://blog.example').steps[0]?.imageUrls).toEqual([
      'https://cdn.example.com/1.jpg',
    ]);
    expect(urls(['Whisk the eggs with sugar.'], '</p></div><li><img src="http://[">')).toEqual([
      [],
    ]);
  });

  it('knows how many photos stand in one image', () => {
    expect(photosInImage('https://x.it/1_tiramisu_strip_19-21.jpg')).toBe(3);
    expect(photosInImage('https://x.it/1_strip_31-32.jpg?v=2')).toBe(2);
    expect(photosInImage('https://x.it/tiramisu_4.jpg')).toBe(1);
    expect(photosInImage('https://x.it/a_strip_1-30.jpg')).toBe(1);
  });
});
