// The names the app's library already has, in the UI language, for the enrich mode to choose
// from: the model then prefers them over inventing new words. And the whole library, to place
// an answer in.
import { listPlaces } from '@/db/repositories/atlas';
import { listIngredients } from '@/db/repositories/ingredients';
import { listTerms } from '@/db/repositories/terms';
import type { I18nText } from '@/db/schema/types';
import type { AppDb } from '@/db/types';

import type { EnrichInput } from './ai/aiClient';
import type { ComposeRequest } from './ai/compose';
import type { Catalog } from './mapDraft';

export function enrichCatalog(db: AppDb, language: 'de' | 'en' | 'it'): EnrichInput['catalog'] {
  const names = (items: readonly { names: I18nText }[]) =>
    items.map((item) => item.names[language] ?? item.names.en ?? '').filter(Boolean);
  const terms = listTerms(db);
  return {
    // Tags since the merged library; the online function still knows the field.
    themes: [],
    tags: names(terms.filter((term) => term.kind === 'tag')),
    cuisines: names(terms.filter((term) => term.kind === 'cuisine')),
    courses: names(terms.filter((term) => term.kind === 'course')),
  };
}

export function composeCatalog(db: AppDb, language: 'de' | 'en' | 'it'): ComposeRequest['catalog'] {
  const appliances = listTerms(db)
    .filter((term) => term.kind === 'appliance')
    .map((term) => term.names[language] ?? term.names.en ?? '')
    .filter(Boolean);
  // The lists are cut to what the function accepts.
  const cut = (names: string[], max: number) =>
    names.slice(0, max).map((name) => name.slice(0, 80));
  const known = enrichCatalog(db, language);
  return {
    themes: known.themes,
    tags: cut(known.tags, 400),
    cuisines: cut(known.cuisines, 200),
    courses: cut(known.courses, 100),
    appliances: cut(appliances, 200),
  };
}

/** Everything a draft is placed in: ingredients, terms and places. */
export function loadCatalog(db: AppDb): Catalog {
  return {
    ingredients: listIngredients(db),
    terms: listTerms(db),
    places: listPlaces(db),
  };
}
