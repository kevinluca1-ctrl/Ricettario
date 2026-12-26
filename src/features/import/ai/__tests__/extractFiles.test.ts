/** @jest-environment node */
import {
  checkFiles,
  extractRecipe,
  FILES_PROMPT_VERSION,
  MAX_FILE_CHARS,
  MAX_FILES,
  sourceKindOf,
  systemPrompt,
  type CallModel,
  type ContentBlock,
  type ModelFile,
} from '../extract';

const image = (data = 'AAAA'): ModelFile => ({ kind: 'image', mediaType: 'image/jpeg', data });
const pdf: ModelFile = { kind: 'pdf', data: 'JVBERi0=' };

describe('files of an AI request', () => {
  it('accepts photos of one recipe, one PDF or one Word file', () => {
    expect(checkFiles([image(), image()]).ok).toBe(true);
    expect(checkFiles([pdf]).ok).toBe(true);
    expect(checkFiles([{ kind: 'docx', data: 'UEsDBA==' }]).ok).toBe(true);
  });

  it('rejects nothing, junk, mixed kinds and too many pages', () => {
    expect(checkFiles([])).toEqual({ ok: false, reason: 'bad_request' });
    expect(checkFiles('x')).toEqual({ ok: false, reason: 'bad_request' });
    expect(checkFiles([{ kind: 'image', mediaType: 'image/gif', data: 'A' }])).toEqual({
      ok: false,
      reason: 'bad_request',
    });
    expect(checkFiles([image(), pdf])).toEqual({ ok: false, reason: 'bad_request' });
    expect(checkFiles([pdf, pdf])).toEqual({ ok: false, reason: 'bad_request' });
    expect(checkFiles(Array.from({ length: MAX_FILES + 1 }, () => image()))).toEqual({
      ok: false,
      reason: 'too_many',
    });
  });

  it('has room for ten pages as the app stores them', () => {
    // A page full of small print, 1600 px high, is about 700 kB; base64 adds a third.
    const page = image('A'.repeat(950_000));
    expect(checkFiles(Array.from({ length: 10 }, () => page)).ok).toBe(true);
  });

  it('rejects a file or a total over the size caps', () => {
    expect(checkFiles([image('A'.repeat(MAX_FILE_CHARS + 1))])).toEqual({
      ok: false,
      reason: 'too_large',
    });
    const big = 'A'.repeat(MAX_FILE_CHARS);
    expect(checkFiles([image(big), image(big)])).toEqual({ ok: false, reason: 'too_large' });
  });

  it('names the source by its first file', () => {
    expect(sourceKindOf([image()], null)).toBe('photo_text');
    expect(sourceKindOf([pdf], null)).toBe('pdf');
    expect(sourceKindOf([{ kind: 'docx', data: 'A' }], null)).toBe('docx');
    expect(sourceKindOf(undefined, 'https://x.example')).toBe('url');
    expect(sourceKindOf(undefined, null)).toBe('text');
  });
});

describe('reading scans and documents', () => {
  const answer = JSON.stringify({
    title: { value: 'Nonna Pina Torta', confidence: 'medium' },
    language: 'it',
    ingredients: [{ rawText: '200 g farina', name: 'farina', quantity: 200, unit: 'g' }],
    steps: [{ text: 'Mescolare.' }],
    source: { name: null, author: null },
  });

  it('sends every page as an image block, in order, and marks the source as photos', async () => {
    const seen: { system: string; content: ContentBlock[] }[] = [];
    const call: CallModel = async (system, messages) => {
      seen.push({ system, content: messages[0]?.content as ContentBlock[] });
      return answer;
    };
    const result = await extractRecipe(
      { text: '', files: [image('one'), image('two')], url: null, uiLanguage: 'it' },
      call,
    );
    expect(result.ok && result.draft.source.kind).toBe('photo_text');
    expect(result.ok && result.promptVersion).toBe(FILES_PROMPT_VERSION);
    const blocks = seen[0]?.content ?? [];
    expect(blocks.map((block) => block.type)).toEqual(['text', 'image', 'text', 'image']);
    expect(blocks[0]).toEqual({ type: 'text', text: 'Page 1 of 2:' });
    expect(blocks[1]).toMatchObject({ type: 'image', source: { data: 'one' } });
    expect(blocks[3]).toMatchObject({ type: 'image', source: { data: 'two' } });
    expect(seen[0]?.system).toContain('ONE recipe');
  });

  it('sends a PDF as a document block and marks the source as pdf', async () => {
    let blocks: ContentBlock[] = [];
    const call: CallModel = async (_system, messages) => {
      blocks = messages[0]?.content as ContentBlock[];
      return answer;
    };
    const result = await extractRecipe(
      { text: '', files: [pdf], url: null, uiLanguage: 'en' },
      call,
    );
    expect(result.ok && result.draft.source.kind).toBe('pdf');
    expect(blocks).toEqual([
      {
        type: 'document',
        source: { type: 'base64', media_type: 'application/pdf', data: 'JVBERi0=' },
      },
    ]);
  });

  it('keeps the plain text prompt unchanged without files and a Word text as docx', async () => {
    expect(systemPrompt('en')).not.toContain('ONE recipe');
    expect(systemPrompt('en', true)).toContain('Handwriting');
    const call: CallModel = async () => answer;
    const result = await extractRecipe(
      {
        text: 'Mehl 200 g. Mischen und backen, dann servieren.',
        kind: 'docx',
        url: null,
        uiLanguage: 'de',
      },
      call,
    );
    expect(result.ok && result.draft.source.kind).toBe('docx');
    expect(result.ok && result.promptVersion).toBe('extract-5');
  });
});
