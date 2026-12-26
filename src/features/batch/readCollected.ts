import { readFilesWithAi, readWithAi } from '@/features/import/ai/aiClient';
import type { DraftRecipe } from '@/features/import/draft';
import { scanToFile } from '@/features/import/filePrep';
import type { DraftQuestions } from '@/features/import/jsonLd';
import { importFromUrl } from '@/features/import/urlImport';
import type { Language } from '@/i18n/languages';

import type { Collected } from './batch';
import type { Outcome } from './reader';

/** One collected recipe: its photos by the AI; a link by the app, and by the AI if need be. */
export async function readCollected(
  { pages, link }: Collected,
  { language, questions }: { language: Language; questions: DraftQuestions },
): Promise<Outcome<DraftRecipe>> {
  if (link) {
    const page = await importFromUrl(link, questions);
    if (page.ok) return { ok: true, recipe: page.envelope.draft };
    if (page.error !== 'no_recipe' || !page.text) return { ok: false, problem: page.error };
    return outcomeOf(await readWithAi({ text: page.text, url: page.url, uiLanguage: language }));
  }
  let files;
  try {
    files = await Promise.all(pages.map((page) => scanToFile(page.path)));
  } catch {
    return { ok: false, problem: 'unreadable' };
  }
  return outcomeOf(await readFilesWithAi({ files, uiLanguage: language }));
}

function outcomeOf(result: Awaited<ReturnType<typeof readWithAi>>): Outcome<DraftRecipe> {
  return result.ok
    ? { ok: true, recipe: result.envelope.draft }
    : { ok: false, problem: result.error };
}
