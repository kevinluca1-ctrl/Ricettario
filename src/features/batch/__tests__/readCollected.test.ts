import { readCollected } from '../readCollected';

const mockLink = jest.fn();
const mockText = jest.fn();
const mockFiles = jest.fn();
jest.mock('@/features/import/urlImport', () => ({
  importFromUrl: (...args: unknown[]) => mockLink(...args),
}));
jest.mock('@/features/import/ai/aiClient', () => ({
  readWithAi: (...args: unknown[]) => mockText(...args),
  readFilesWithAi: (...args: unknown[]) => mockFiles(...args),
}));
jest.mock('@/features/import/filePrep', () => ({
  scanToFile: async (path: string) => {
    if (path === 'gone') throw new Error('no file');
    return { kind: 'image', mediaType: 'image/jpeg', data: path };
  },
}));

const page = (path: string) => ({ path, thumbPath: null, width: 1, height: 1 });
const options = { language: 'de' as const, questions: { quantityRange: (line: string) => line } };
const read = { ok: true, envelope: { draft: 'recipe' } };

beforeEach(() => {
  for (const mock of [mockLink, mockText, mockFiles]) mock.mockReset();
});

it('reads all pages of a recipe in one go', async () => {
  mockFiles.mockResolvedValue(read);
  expect(await readCollected({ pages: [page('a'), page('b')], link: '' }, options)).toEqual({
    ok: true,
    recipe: 'recipe',
  });
  expect(mockFiles.mock.calls[0][0]).toMatchObject({
    files: [{ data: 'a' }, { data: 'b' }],
    uiLanguage: 'de',
  });
});

it('takes a link without the AI when the page holds its recipe', async () => {
  mockLink.mockResolvedValue(read);
  expect(await readCollected({ pages: [], link: 'https://a.example' }, options)).toMatchObject({
    ok: true,
  });
  expect(mockText).not.toHaveBeenCalled();
});

it('lets the AI read the text of a page that has none', async () => {
  mockLink.mockResolvedValue({
    ok: false,
    error: 'no_recipe',
    url: 'https://a.example',
    text: 'Mehl',
  });
  mockText.mockResolvedValue({ ok: false, error: 'ai_not_a_recipe' });
  expect(await readCollected({ pages: [], link: 'https://a.example' }, options)).toEqual({
    ok: false,
    problem: 'ai_not_a_recipe',
  });
  expect(mockText).toHaveBeenCalledWith({
    text: 'Mehl',
    url: 'https://a.example',
    uiLanguage: 'de',
  });
});

it('says what is wrong with a link or a photo that is gone', async () => {
  mockLink.mockResolvedValue({ ok: false, error: 'blocked', url: null });
  expect(await readCollected({ pages: [], link: 'https://a.example' }, options)).toEqual({
    ok: false,
    problem: 'blocked',
  });
  expect(await readCollected({ pages: [page('gone')], link: '' }, options)).toEqual({
    ok: false,
    problem: 'unreadable',
  });
});
