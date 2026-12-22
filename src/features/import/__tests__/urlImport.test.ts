/** @jest-environment node */
import { readFileSync } from 'fs';
import { join } from 'path';

import type { DraftQuestions } from '../jsonLd';
import { findUrl, importFromUrl, pageText } from '../urlImport';

const questions: DraftQuestions = { quantityRange: (line) => `Which amount: ${line}?` };
const chefkoch = readFileSync(join(__dirname, 'fixtures', 'chefkoch-apfelkuchen.html'), 'utf8');
const URL_TEXT =
  'https://www.chefkoch.de/rezepte/406811130193846/Apfelkuchen-Grossmutters-Art.html';

function answer(status: number, body = '', type = 'text/html; charset=utf-8') {
  return jest.fn(async () => new Response(body, { status, headers: { 'content-type': type } }));
}

describe('website import', () => {
  it('finds the address in pasted or shared text', () => {
    expect(findUrl(`Schau mal: ${URL_TEXT} lecker!`)).toBe(URL_TEXT);
    expect(findUrl('(https://www.bbcgoodfood.com/recipes/carbonara).')).toBe(
      'https://www.bbcgoodfood.com/recipes/carbonara',
    );
    expect(findUrl('www.chefkoch.de')).toBeNull();
    expect(findUrl('http://localhost/x')).toBeNull();
    expect(findUrl('')).toBeNull();
  });

  it('loads the page with the app contact and returns a draft from the JSON-LD reader', async () => {
    const fetch = answer(200, chefkoch);
    const result = await importFromUrl(`Rezept: ${URL_TEXT}`, questions, { fetch, now: () => 42 });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(URL_TEXT);
    expect((init.headers as Record<string, string>)['User-Agent']).toMatch(
      /^Ricettario\/.+ \(https:\/\/github\.com\/kevinluca1-ctrl\/Ricettario\)$/,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.envelope).toMatchObject({ reader: 'json_ld', model: null, createdAt: 42 });
    expect(result.envelope.draft.title.value).toBe('Apfelkuchen vom Blech - nach Omas Art');
    expect(result.envelope.draft.source.url).toBe(URL_TEXT);
  });

  it('names what went wrong, so the screen can offer the next step', async () => {
    const run = (fetch: jest.Mock) => importFromUrl(URL_TEXT, questions, { fetch });
    expect(await importFromUrl('kein Link', questions)).toEqual({
      ok: false,
      error: 'invalid_url',
      url: null,
    });
    expect(await run(answer(403))).toMatchObject({ ok: false, error: 'blocked', url: URL_TEXT });
    expect(await run(answer(402))).toMatchObject({ error: 'blocked' });
    expect(await run(answer(404))).toMatchObject({ error: 'not_found' });
    expect(await run(answer(500))).toMatchObject({ error: 'offline' });
    expect(await run(answer(200, '%PDF', 'application/pdf'))).toMatchObject({ error: 'not_html' });
    expect(await run(answer(200, '<html><body>Hallo</body></html>'))).toMatchObject({
      error: 'no_recipe',
    });
    expect(await run(answer(200, 'x'.repeat(5_000_001)))).toMatchObject({ error: 'too_large' });
    const offline = jest.fn(async () => {
      throw new TypeError('Network request failed');
    });
    expect(await run(offline)).toMatchObject({ error: 'offline' });
  });

  it('gives up after the time limit', async () => {
    const slow = jest.fn(
      (_url: string, init: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    const result = await importFromUrl(URL_TEXT, questions, {
      fetch: slow as unknown as typeof fetch,
      timeoutMs: 10,
    });
    expect(result).toMatchObject({ ok: false, error: 'offline' });
  });
});

describe('page text for the AI reader', () => {
  it('keeps the visible text and drops scripts, menus and forms', () => {
    const html =
      '<html><head><title>x</title></head><body><nav>Menu</nav><script>var a=1</script>' +
      '<h1>Pancakes</h1><p>200 g flour</p><p>Mix.</p><form>Newsletter</form><footer>Imprint</footer></body></html>';
    expect(pageText(html)).toBe('Pancakes 200 g flour\nMix.');
  });

  it('hands the text of a page without recipe data back with the error', async () => {
    const html = '<html><body><h1>About us</h1><p>We love food.</p></body></html>';
    const result = await importFromUrl('https://example.com/about', questions, {
      fetch: answer(200, html),
    });
    expect(result).toMatchObject({ ok: false, error: 'no_recipe', text: 'About us We love food.' });
  });
});
