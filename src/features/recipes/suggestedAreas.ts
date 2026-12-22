import type { TFunction } from 'i18next';

import {
  SUGGESTION_AREA_NAMES,
  SUGGESTION_AREAS,
  type SuggestibleField,
  type SuggestionArea,
} from '@/features/suggestions/candidates';
import type { SuggestedBy } from '@/features/suggestions/useFormSuggestions';

import type { RecipeFormValues } from './form';

const LABELS = {
  title: 'form.fields.title',
  description: 'form.fields.description',
  servings: 'form.fields.servings',
  yieldNote: 'suggestions.fields.yieldNote',
  prepMin: 'form.fields.prepMin',
  cookMin: 'form.fields.cookMin',
  restMin: 'form.fields.restMin',
  difficulty: 'form.fields.difficulty',
  course: 'form.fields.course',
  cuisine: 'form.fields.cuisine',
  tags: 'form.fields.tags',
  origins: 'suggestions.fields.origins',
  themeIds: 'suggestions.fields.themeIds',
  dishLocalName: 'form.fields.dishLocalName',
  appliances: 'form.sections.equipment',
  notes: 'form.fields.notes',
  goodToKnow: 'detail.goodToKnow',
} as const satisfies Partial<Record<SuggestibleField, string>>;

/** The areas that hold suggestions right now, each with one line about what is in it. */
export function suggestedAreas(
  suggested: SuggestedBy,
  values: RecipeFormValues,
  t: TFunction<'recipes'>,
): { area: SuggestionArea; summary: string }[] {
  const describe = (field: SuggestibleField): string => {
    if (field === 'ingredients') {
      const groups = values.ingredients.filter((row) => row.kind === 'group').length;
      const lines = t('suggestions.count.ingredients', {
        count: values.ingredients.length - groups,
      });
      return groups > 0 ? `${lines}, ${t('suggestions.count.groups', { count: groups })}` : lines;
    }
    if (field === 'steps') return t('suggestions.count.steps', { count: values.steps.length });
    return t(LABELS[field]);
  };
  return SUGGESTION_AREA_NAMES.flatMap((area) => {
    const fields = SUGGESTION_AREAS[area].filter((field) => suggested[field]);
    return fields.length > 0 ? [{ area, summary: fields.map(describe).join(', ') }] : [];
  });
}
