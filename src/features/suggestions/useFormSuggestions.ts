import { useEffect, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';

import type { RecipeFormValues } from '@/features/recipes/form';

import { SUGGESTIBLE_FIELDS, type SuggestibleField, type SuggestibleValues } from './candidates';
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
  servingSize: '',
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
};

const isSuggestible = (name: string): name is SuggestibleField =>
  (SUGGESTIBLE_FIELDS as readonly string[]).includes(name);

const marked = (suggested: SuggestedBy) => Object.keys(suggested) as SuggestibleField[];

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
 * Values that were filled in for the user (docs/PLAN.md 6.10, docs/adr/0038): which fields still
 * hold one and from where. They count as part of the recipe; a change makes a field the user's
 * own.
 */
export function useFormSuggestions(
  form: UseFormReturn<RecipeFormValues>,
  initial: SuggestedBy = {},
) {
  const [suggested, setSuggested] = useState<SuggestedBy>(initial);
  /** What came in last while the form was open: this can be taken back. */
  const [added, setAdded] = useState<readonly SuggestibleField[]>([]);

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

  /** Replaces what was filled in earlier. Fields the user typed or changed keep their values. */
  const apply = (values: Partial<SuggestibleValues>, source: SuggestionSource) => {
    const states = toStates(form.getValues(), suggested);
    const next = mergeSuggestions(clearSuggestions(states, EMPTY), values, source);
    write(next, states);
    setAdded(marked(suggestedOf(next)));
  };

  /** Puts values only into fields that are empty now. */
  const fill = (values: Partial<SuggestibleValues>, source: SuggestionSource): number => {
    const states = toStates(form.getValues(), suggested);
    const missing = Object.fromEntries(
      Object.entries(values).filter(([key]) => isEmptyValue(states[key as SuggestibleField].value)),
    ) as Partial<SuggestibleValues>;
    const next = mergeSuggestions(states, missing, source);
    write(next, states);
    const now = marked(suggestedOf(next)).filter((key) => !suggested[key]);
    setAdded(now);
    return now.length;
  };

  const last = added.filter((key) => suggested[key]);
  /** Empties what came in last and was not changed since; null when there is nothing. */
  const undo =
    last.length === 0
      ? null
      : () => {
          for (const key of last) form.setValue(key, EMPTY[key], { shouldDirty: true });
          const rest = { ...suggested };
          for (const key of last) delete rest[key];
          setSuggested(rest);
          setAdded([]);
        };

  return { suggested, apply, fill, undo };
}

export type FormSuggestions = ReturnType<typeof useFormSuggestions>;
