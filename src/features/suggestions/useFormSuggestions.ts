import { useEffect, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import type { RecipeFormValues } from '@/features/recipes/form';

import {
  SUGGESTIBLE_FIELDS,
  SUGGESTION_AREAS,
  type SuggestibleField,
  type SuggestibleValues,
  type SuggestionArea,
} from './candidates';
import {
  clearSuggestions,
  isEmptyValue,
  mergeSuggestions,
  type FieldStates,
  type SuggestionSource,
} from './merge';

export type SuggestedBy = Partial<Record<SuggestibleField, SuggestionSource>>;

const EMPTY: SuggestibleValues = {
  title: '',
  description: '',
  servings: '4',
  yieldNote: '',
  restMin: '',
  tags: [],
  ingredients: [],
  appliances: [],
  steps: [],
  notes: '',
  goodToKnow: '',
  dishLocalName: '',
  cuisine: '',
  course: '',
  difficulty: null,
  prepMin: '',
  cookMin: '',
  origins: [],
  themeIds: [],
};

const isSuggestible = (name: string): name is SuggestibleField =>
  (SUGGESTIBLE_FIELDS as readonly string[]).includes(name);

function toStates(
  values: RecipeFormValues,
  suggested: SuggestedBy,
): FieldStates<SuggestibleValues> {
  const states = {} as Record<SuggestibleField, { value: unknown; suggestedBy?: SuggestionSource }>;
  for (const key of SUGGESTIBLE_FIELDS) {
    const source = suggested[key];
    states[key] = source ? { value: values[key], suggestedBy: source } : { value: values[key] };
  }
  return states as FieldStates<SuggestibleValues>;
}

function suggestedOf(states: FieldStates<SuggestibleValues>): SuggestedBy {
  const result: SuggestedBy = {};
  for (const key of SUGGESTIBLE_FIELDS) {
    const source = states[key].suggestedBy;
    if (source) result[key] = source;
  }
  return result;
}

/**
 * Suggested values in the recipe form (docs/PLAN.md 6.10): which fields hold an
 * unconfirmed suggestion and from where. Typing in such a field confirms it.
 */
export function useFormSuggestions(
  form: UseFormReturn<RecipeFormValues>,
  initial: SuggestedBy = {},
) {
  const [suggested, setSuggested] = useState<SuggestedBy>(initial);

  useEffect(() => {
    return form.subscribe({
      formState: { values: true },
      callback: ({ name, type }) => {
        const field = name?.split('.')[0];
        if (type !== 'change' || !field || !isSuggestible(field)) return;
        setSuggested((current) => {
          if (!current[field]) return current;
          const { [field]: _confirmed, ...rest } = current;
          return rest;
        });
      },
    });
  }, [form]);

  const write = (
    next: FieldStates<SuggestibleValues>,
    previous: FieldStates<SuggestibleValues>,
  ) => {
    for (const key of SUGGESTIBLE_FIELDS) {
      if (next[key].value !== previous[key].value) {
        form.setValue(key, next[key].value, { shouldDirty: true });
      }
    }
    setSuggested(suggestedOf(next));
  };

  /**
   * Replaces earlier unconfirmed suggestions with these. Fields the user typed or
   * confirmed keep their values.
   */
  const apply = (values: Partial<SuggestibleValues>, source: SuggestionSource) => {
    const states = toStates(form.getValues(), suggested);
    write(mergeSuggestions(clearSuggestions(states, EMPTY), values, source), states);
  };

  /** Puts values only into fields that are empty now; other suggestions stay as they are. */
  const fill = (values: Partial<SuggestibleValues>, source: SuggestionSource): number => {
    const states = toStates(form.getValues(), suggested);
    const missing = Object.fromEntries(
      Object.entries(values).filter(([key]) => isEmptyValue(states[key as SuggestibleField].value)),
    ) as Partial<SuggestibleValues>;
    const next = mergeSuggestions(states, missing, source);
    write(next, states);
    return Object.keys(suggestedOf(next)).length - Object.keys(suggestedOf(states)).length;
  };

  const without = (area: SuggestionArea) => {
    const rest = { ...suggested };
    for (const field of SUGGESTION_AREAS[area]) delete rest[field];
    return rest;
  };

  /** Keeps what an area suggests. */
  const confirm = (area: SuggestionArea) => setSuggested(without(area));

  /** Empties the suggested fields of an area. */
  const remove = (area: SuggestionArea) => {
    for (const field of SUGGESTION_AREAS[area]) {
      if (suggested[field]) form.setValue(field, EMPTY[field], { shouldDirty: true });
    }
    setSuggested(without(area));
  };

  const confirmAll = () => setSuggested({});

  const removeAll = () => {
    const states = toStates(form.getValues(), suggested);
    write(clearSuggestions(states, EMPTY), states);
  };

  return { suggested, apply, fill, confirm, remove, confirmAll, removeAll };
}

export type FormSuggestions = ReturnType<typeof useFormSuggestions>;
