// The names the app's library already has, in the UI language, for the enrich mode to choose
// from: the model then prefers them over inventing new words.
import { listThemes } from '@/db/repositories/atlas';
import { listTerms } from '@/db/repositories/terms';
import type { I18nText } from '@/db/schema/types';
import type { AppDb } from '@/db/types';

import type { EnrichInput } from './ai/aiClient';

export function enrichCatalog(db: AppDb, language: 'de' | 'en' | 'it'): EnrichInput['catalog'] {
  const names = (items: readonly { names: I18nText }[]) =>
    items.map((item) => item.names[language] ?? item.names.en ?? '').filter(Boolean);
  const terms = listTerms(db);
  return {
    themes: names(listThemes(db)),
    tags: names(terms.filter((term) => term.kind === 'tag')),
    cuisines: names(terms.filter((term) => term.kind === 'cuisine')),
    courses: names(terms.filter((term) => term.kind === 'course')),
  };
}
