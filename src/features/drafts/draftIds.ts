// Names and addresses of drafts: one per recipe and per translation of it, any number of new
// ones. Pure.
import type { Href } from 'expo-router';

import type { DraftListItem } from '@/db/repositories/drafts';
import { isLanguage, type Language } from '@/i18n/languages';

export const editDraftId = (recipeId: string) => `edit:${recipeId}`;
export const translationDraftId = (recipeId: string, to: Language) =>
  `translation:${recipeId}:${to}`;

export function translationLanguage(draft: Pick<DraftListItem, 'id' | 'kind'>): Language | null {
  const to = draft.kind === 'translation' ? draft.id.split(':').at(-1) : null;
  return isLanguage(to) ? to : null;
}

/** The screen a draft goes on in. */
export function draftHref(draft: DraftListItem): Href {
  const to = translationLanguage(draft);
  if (draft.recipeId && to) {
    return { pathname: '/recipe/[id]/translate', params: { id: draft.recipeId, to } };
  }
  if (draft.recipeId) return { pathname: '/recipe/[id]/edit', params: { id: draft.recipeId } };
  return {
    pathname: draft.kind === 'import' ? '/recipe/import' : '/recipe/new',
    params: { draft: draft.id },
  };
}
