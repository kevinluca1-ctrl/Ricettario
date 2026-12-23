/** @jest-environment node */
import { readFileSync } from 'fs';
import { join } from 'path';

import { isoMinutes, jsonLdToDraft, plainText, stepNumbers, type DraftQuestions } from '../jsonLd';

/**
 * Pages saved from the sites on 2026-12-07. Only the JSON-LD is kept and long texts are
 * cut (the repository is public); the structure is exactly what the sites send.
 */
function page(name: string): string {
  return readFileSync(join(__dirname, 'fixtures', name), 'utf8');
}

const questions: DraftQuestions = { quantityRange: (line) => `Which amount: ${line}?` };

function read(name: string, url = 'https://example.org/recipe') {
  const result = jsonLdToDraft(page(name), { url, questions });
  if (!result.ok) throw new Error(`${result.reason} ${result.error ?? ''}`);
  return result.draft;
}

describe('website import from JSON-LD', () => {
  it('reads Chefkoch: @graph references, sections, German lines', () => {
    const url = 'https://www.chefkoch.de/rezepte/406811130193846/Apfelkuchen-Grossmutters-Art.html';
    const draft = read('chefkoch-apfelkuchen.html', url);
    expect(draft.title).toEqual({
      value: 'Apfelkuchen vom Blech - nach Omas Art',
      confidence: 'high',
    });
    expect(draft.language).toBe('de');
    expect(draft.servings).toEqual({ value: 1, confidence: 'high' });
    expect([draft.prepMin, draft.cookMin]).toEqual([20, 30]);
    expect([draft.cuisine, draft.course]).toEqual(['Deutsch', 'Backen']);
    expect(draft.tags).toEqual(['Vegetarisch', 'einfach', 'Kuchen', 'Frucht']);
    expect(draft.ingredients.map((row) => [row.quantity, row.unit, row.name])).toEqual([
      [3, null, 'große Äpfel'],
      [250, 'g', 'Margarine'],
      [5, null, 'Eier'],
      [250, 'g', 'Zucker'],
      [1, 'pack', 'Vanillinzucker'],
      [350, 'g', 'Weizenmehl Type 405'],
      [1, 'pack', 'Backpulver'],
      [null, null, 'Fett für das Blech'],
    ]);
    expect(draft.steps).toHaveLength(3);
    expect(draft.steps[0]?.text).toBe('Äpfel schälen und in kleine Stücke schneiden.');
    expect(draft.steps[2]).toMatchObject({ durationMin: 30, temperatureC: 200 });
    expect(draft.imageUrl).toMatch(/^https:\/\/img\.chefkoch-cdn\.de\//);
    expect(draft.source).toEqual({
      kind: 'url',
      url,
      name: 'Chefkoch',
      author: 'Alea1972',
      license: null,
    });
    expect(draft.uncertainties).toEqual([]);
  });

  it('reads GialloZafferano: amounts after the name, photo numbers removed from steps', () => {
    const draft = read(
      'giallozafferano-carbonara.html',
      'https://ricette.giallozafferano.it/Spaghetti-alla-Carbonara.html',
    );
    expect(draft.language).toBe('it');
    expect(draft.servings.value).toBe(4);
    expect(draft.ingredients.map((row) => [row.name, row.quantity, row.unit])).toEqual([
      ['Spaghetti', 320, 'g'],
      ['Guanciale', 150, 'g'],
      ['Tuorli', 6, null],
      ['Pecorino Romano DOP', 50, 'g'],
      ['Pepe nero', null, 'to_taste'],
    ]);
    expect(draft.steps[2]?.text).toBe(
      'Aggiungete il Pecorino e insaporite con il pepe nero. Amalgamate il tutto con una frusta a mano, sino ad ottenere una crema liscia.',
    );
    expect(draft.steps[1]?.text).toContain('padella antiaderente e rosolate per circa 10 minuti');
    expect(draft.source.name).toBe('GialloZafferano');
  });

  it('reads BBC Good Food: HowToStep objects, author, cuisine', () => {
    const draft = read('bbcgoodfood-carbonara.html');
    expect(draft.title.value).toBe('Ultimate spaghetti carbonara recipe');
    expect(draft.language).toBe('en');
    expect(draft.servings).toEqual({ value: 4, confidence: 'high' });
    expect(draft.cuisine).toBe('Italian');
    expect(draft.course).toBe('Dinner, Main course');
    expect(draft.ingredients[0]).toMatchObject({ quantity: 100, unit: 'g', name: 'pancetta' });
    expect(draft.steps[0]?.text).toBe('Put a large saucepan of water on to boil.');
    expect(draft.source).toMatchObject({
      url: 'https://www.bbcgoodfood.com/recipes/ultimate-spaghetti-carbonara-recipe',
      name: 'Good Food',
      author: 'Angela Nilsen',
    });
  });

  it('reads EAT SMARTER: only a total time, spaced-out lines', () => {
    const draft = read('eatsmarter-carbonara.html');
    expect([draft.prepMin, draft.cookMin]).toEqual([25, null]);
    expect(draft.cuisine).toBe('Italienische');
    expect(draft.ingredients.find((row) => row.name === 'Schnittlauch')).toMatchObject({
      quantity: 0.5,
      unit: 'bunch',
      rawText: '0.5 Bund Schnittlauch',
    });
    expect(draft.ingredients.find((row) => row.name === 'Salz')?.quantity).toBeNull();
    expect(draft.steps[0]?.text).not.toMatch(/\r|\n/);
  });

  it('reads Misya: Italian units with "di", servings as text, glued sentences split', () => {
    const draft = read('misya-tiramisu.html');
    expect(draft.servings).toEqual({ value: 8, confidence: 'high' });
    expect(draft.ingredients[0]).toMatchObject({ quantity: 400, unit: 'g', name: 'savoiardi' });
    expect(draft.ingredients[4]).toMatchObject({ quantity: 6, unit: 'tbsp', name: 'zucchero' });
    expect(draft.steps[0]?.text).not.toMatch(/[a-z]\.[A-Z]/);
    expect(draft.source).toMatchObject({ name: 'Misya.info', author: 'Flavia Imperatore' });
  });

  it('handles sections, ingredient groups, ranges, a non-people yield and text instructions', () => {
    const html = `<html lang="de"><script type="application/ld+json">${JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'WebSite', name: 'Omas Blog' },
        {
          '@type': ['Recipe', 'NewsArticle'],
          name: 'Brot &amp; Butter',
          recipeYield: '1 Laib',
          prepTime: 'PT1H30M',
          recipeIngredient: [
            'Für den Teig:',
            '500 g Mehl',
            '2-3 TL Salz',
            'Zum Bestreichen:',
            '1 Ei',
          ],
          recipeInstructions: [
            {
              '@type': 'HowToSection',
              name: 'Teig',
              itemListElement: [
                {
                  '@type': 'HowToStep',
                  text: '<p>Alles verkneten.</p>',
                  image: 'https://x.org/1.jpg',
                },
                { '@type': 'HowToStep', text: '1 Stunde gehen lassen.' },
              ],
            },
            {
              '@type': 'HowToSection',
              name: 'Backen',
              itemListElement: [{ '@type': 'HowToStep', text: 'Bei 220 °C 40 Minuten backen.' }],
            },
          ],
        },
      ],
    })}</script></html>`;
    const result = jsonLdToDraft(html, { url: 'https://omas.example/brot', questions });
    if (!result.ok) throw new Error(result.reason);
    const { draft } = result;
    expect(draft.title.value).toBe('Brot & Butter');
    expect(draft.servings).toEqual({ value: null, confidence: 'low' });
    expect(draft.yieldNote).toBe('1 Laib');
    expect(draft.prepMin).toBe(90);
    expect(draft.ingredients.map((row) => [row.groupLabel, row.name])).toEqual([
      ['Für den Teig', 'Mehl'],
      ['Für den Teig', 'Salz'],
      ['Zum Bestreichen', 'Ei'],
    ]);
    expect(draft.ingredients[1]).toMatchObject({ quantity: 2, unit: 'tsp', confidence: 'medium' });
    expect(draft.uncertainties).toEqual([
      {
        id: 'range-1',
        field: 'ingredients.1.quantity',
        question: 'Which amount: 2-3 TL Salz?',
        options: ['2', '3'],
        suggested: '2',
      },
    ]);
    expect(draft.steps.map((step) => step.text)).toEqual([
      'Teig: Alles verkneten.',
      '1 Stunde gehen lassen.',
      'Backen: Bei 220 °C 40 Minuten backen.',
    ]);
    expect(draft.steps[0]?.imageUrls).toEqual(['https://x.org/1.jpg']);
    expect(draft.steps[1]?.durationMin).toBe(60);
    expect(draft.source.name).toBe('Omas Blog');

    const text = jsonLdToDraft(
      `<script type="application/ld+json">{"@type":"Recipe","name":"Tee","recipeInstructions":"1. Wasser kochen.\\n2. Ziehen lassen."}</script>`,
      { url: 'https://t.example', questions },
    );
    expect(text.ok && text.draft.steps.map((step) => step.text)).toEqual([
      'Wasser kochen.',
      'Ziehen lassen.',
    ]);
  });

  it('says why when a page has no usable recipe', () => {
    const options = { url: 'https://example.org', questions };
    expect(jsonLdToDraft('<html><body>Hallo</body></html>', options)).toEqual({
      ok: false,
      reason: 'no_recipe',
    });
    expect(
      jsonLdToDraft('<script type="application/ld+json">{ broken</script>', options),
    ).toMatchObject({ ok: false, reason: 'no_recipe' });
    const empty = jsonLdToDraft(
      '<script type="application/ld+json">{"@type":"Recipe","name":"Leer"}</script>',
      options,
    );
    expect(empty).toMatchObject({ ok: false, reason: 'invalid' });
  });
});

describe('JSON-LD helpers', () => {
  it('reads ISO durations', () => {
    expect(isoMinutes('PT15M')).toBe(15);
    expect(isoMinutes('PT1H30M')).toBe(90);
    expect(isoMinutes('P0DT0H20M')).toBe(20);
    expect(isoMinutes('P1D')).toBe(1440);
    expect(isoMinutes('PT0M')).toBeNull();
    expect(isoMinutes('20 min')).toBeNull();
  });

  it('finds one duration and one temperature in a step, nothing when unclear', () => {
    expect(stepNumbers('Bei 180 Grad 45 Minuten backen.')).toEqual({
      durationMin: 45,
      temperatureC: 180,
    });
    expect(stepNumbers('Cuocere in forno a 200° per 1 ora.')).toEqual({
      durationMin: 60,
      temperatureC: 200,
    });
    expect(stepNumbers('10 Minuten kochen, dann 5 Minuten ruhen.')).toEqual({
      durationMin: null,
      temperatureC: null,
    });
    expect(stepNumbers('Add 2 eggs.')).toEqual({ durationMin: null, temperatureC: null });
  });

  it('turns HTML into plain text', () => {
    expect(plainText('Mehl &amp; Zucker<br>mischen&nbsp;&frac12; Std.')).toBe(
      'Mehl & Zucker\nmischen ½ Std.',
    );
    expect(plainText('caff&egrave; &#8211; latte &#x2019;')).toBe('caffè – latte ’');
  });
});
