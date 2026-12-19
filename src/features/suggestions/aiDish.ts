// Turns the AI's answer about an unknown dish into form suggestions (docs/PLAN.md 6.10,
// level 6). Pure. Only what the app can place is suggested: a cuisine, course, place or
// theme that is not in the app's lists is left out, never created.
import type { Catalog } from '@/features/import/mapDraft';
import { matchPlace, matchTerm, matchThemes } from '@/features/import/mapDraft';
import type { DishSuggestion } from '@/features/import/ai/dish';
import type { Language } from '@/i18n/languages';

import type { SuggestibleValues } from './candidates';

const text = (value: number | null) => (value === null ? '' : String(value));

export function aiDishSuggestion(
  dish: DishSuggestion,
  typed: string,
  catalog: Pick<Catalog, 'terms' | 'places' | 'themes'>,
  language: Language,
): Partial<SuggestibleValues> {
  const title = dish.names[language] ?? dish.names.en ?? typed.trim();
  const placeId = dish.origin
    ? matchPlace(catalog.places, dish.origin.placeName, dish.origin.countryCode)
    : null;
  const local = dish.names.local && dish.names.local !== title ? dish.names.local : '';
  return {
    title,
    dishLocalName: local,
    cuisine: matchTerm(catalog.terms, 'cuisine', dish.cuisine) ?? '',
    course: matchTerm(catalog.terms, 'course', dish.course) ?? '',
    difficulty: dish.difficulty,
    prepMin: text(dish.prepMin),
    cookMin: text(dish.cookMin),
    origins: placeId ? [{ placeId, role: 'primary' }] : [],
    themeIds: matchThemes(catalog.themes, dish.themes),
  };
}
