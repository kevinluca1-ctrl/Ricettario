import { useEffect, useRef, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import { useDb } from '@/db/DatabaseProvider';
import { useAiAccess } from '@/features/account/useAiAccess';
import { useDietProfile } from '@/features/diets/useDietProfile';
import { composeWithAi, enrichWithAi, type AiError } from '@/features/import/ai/aiClient';
import { composedToDraft, composeRequestFor } from '@/features/import/composed';
import { composeCatalog, enrichCatalog, loadCatalog } from '@/features/import/enrichCatalog';
import type { FormSuggestions } from '@/features/suggestions/useFormSuggestions';
import { useLanguage } from '@/i18n/LanguageProvider';

import {
  draftValues,
  emptyFields,
  enrichInputFor,
  enrichmentDraft,
  ingredientNames,
  needsWriting,
} from './fillWithAi';
import type { RecipeFormValues } from './form';
import { parseQuantity } from './format';

export type GapFillerState =
  | { status: 'idle' }
  | { status: 'busy' }
  /** How many fields were filled; 0 means the AI had nothing to add. */
  | { status: 'done'; count: number }
  | { status: 'error'; error: AiError };

/**
 * The form's one AI action: fills what is empty and leaves everything else alone. `auto` runs it
 * once when the form opens (recipe menu, "Fill in details with AI").
 */
export function useGapFiller(
  form: UseFormReturn<RecipeFormValues>,
  suggestions: FormSuggestions,
  auto: boolean,
) {
  const { t } = useTranslation('recipes');
  const db = useDb();
  const { blocked } = useAiAccess();
  const { language } = useLanguage();
  const profile = useDietProfile();
  const [state, setState] = useState<GapFillerState>({ status: 'idle' });
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = async () => {
    if (state.status === 'busy') return;
    if (blocked !== null) {
      setState({ status: 'error', error: blocked });
      return;
    }
    const values = form.getValues();
    const name = values.title.trim();
    if (name.length < 2 || emptyFields(values).length === 0) {
      setState({ status: 'done', count: 0 });
      return;
    }
    setState({ status: 'busy' });
    let draft;
    if (needsWriting(values)) {
      const typed = parseQuantity(values.servings);
      const servings = typed.ok && typed.value ? typed.value : 4;
      const result = await composeWithAi(
        composeRequestFor({
          name,
          wishes: { servings, maxMinutes: null, wish: '', useProfile: true },
          profile,
          given: {
            ingredients: ingredientNames(values),
            steps: values.steps.map((step) => step.text),
          },
          language,
          catalog: composeCatalog(db, language),
        }),
      );
      if (!alive.current) return;
      if (!result.ok) return setState({ status: 'error', error: result.error });
      draft = composedToDraft(result.data, {
        title: name,
        servings,
        language,
        sourceName: t('import.ai.sourceName'),
      });
    } else {
      const result = await enrichWithAi(
        enrichInputFor(values, language, enrichCatalog(db, language)),
      );
      if (!alive.current) return;
      if (!result.ok) return setState({ status: 'error', error: result.error });
      draft = enrichmentDraft(result.data, language);
    }
    const count = latest.current.fill(draftValues(draft, language, loadCatalog(db)), 'ai');
    setState({ status: 'done', count });
  };

  // The user may keep typing while the AI answers: the newest form state counts.
  const latest = useRef(suggestions);
  const start = useRef(run);
  useEffect(() => {
    latest.current = suggestions;
    start.current = run;
  });
  const started = useRef(false);
  useEffect(() => {
    if (!auto || started.current) return;
    started.current = true;
    void start.current();
  }, [auto]);

  return { state, run: () => void run(), open: blocked === null };
}
