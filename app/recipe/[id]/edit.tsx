import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { MissingPage } from '@/components/MissingPage';
import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { getRecipe, toRecipeInput, updateRecipe } from '@/db/repositories/recipes';
import { editDraftId } from '@/features/drafts/draftIds';
import { resumeForm } from '@/features/drafts/draftPayload';
import { useDraft } from '@/features/drafts/useDraft';
import { useFormDraft } from '@/features/drafts/useFormDraft';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues, type RecipeFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import { writtenLanguage } from '@/features/recipes/writtenLanguage';
import type { Language } from '@/i18n/languages';
import { useLanguage } from '@/i18n/LanguageProvider';
import { deletePhotoFiles } from '@/lib/photoFiles';

/**
 * Edit a saved recipe. With `ai=1` (menu: "Fill in details with AI", ADR-0009) the form asks the
 * AI right away; its answer fills only the empty fields, as suggestions, and nothing is saved
 * before the user taps Save.
 */
export default function EditRecipeScreen() {
  const { id, ai } = useLocalSearchParams<{ id: string; ai?: string }>();
  const { language } = useLanguage();
  const db = useDb();
  // Read once: the form owns the values while editing.
  const [start] = useState(() => {
    const detail = getRecipe(db, id);
    return detail
      ? {
          values: toFormValues(toRecipeInput(detail), language),
          written: writtenLanguage(detail.recipe, language),
        }
      : null;
  });
  return start ? (
    <EditRecipe id={id} {...start} autoFill={ai === '1'} />
  ) : (
    <MissingPage kind="recipe" />
  );
}

function EditRecipe({
  id,
  values: saved,
  written,
  autoFill,
}: {
  id: string;
  /** The recipe as it is saved. */
  values: RecipeFormValues;
  written: Language;
  autoFill: boolean;
}) {
  const mutate = useDbMutation();
  const draft = useDraft({ id: editDraftId(id), kind: 'edit', recipeId: id });
  const kept = draft.start?.payload.form;
  const [initialValues] = useState(() => (kept ? resumeForm(kept, saved) : saved));
  const formDraft = useFormDraft(draft, saved);

  const onSubmit = useCallback(
    (input: RecipeInput) => {
      const { removedPhotoUris } = mutate((db) =>
        db.transaction((tx) => {
          draft.removeIn(tx);
          return updateRecipe(tx, id, input);
        }),
      );
      deletePhotoFiles(removedPhotoUris);
      draft.finish();
      router.back();
    },
    [draft, mutate, id],
  );

  return (
    <RecipeForm
      initialValues={initialValues}
      initialSuggested={kept?.suggested}
      language={written}
      autoFill={autoFill}
      draft={formDraft}
      onSubmit={onSubmit}
    />
  );
}
