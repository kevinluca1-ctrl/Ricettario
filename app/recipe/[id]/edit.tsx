import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { MissingPage } from '@/components/MissingPage';
import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { getRecipe, toRecipeInput, updateRecipe } from '@/db/repositories/recipes';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import { writtenLanguage } from '@/features/recipes/writtenLanguage';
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
  const mutate = useDbMutation();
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

  const onSubmit = useCallback(
    (input: RecipeInput) => {
      const { removedPhotoUris } = mutate((tx) => updateRecipe(tx, id, input));
      deletePhotoFiles(removedPhotoUris);
      router.back();
    },
    [mutate, id],
  );

  if (!start) {
    return <MissingPage kind="recipe" />;
  }
  return (
    <RecipeForm
      initialValues={start.values}
      language={start.written}
      autoFill={ai === '1'}
      onSubmit={onSubmit}
    />
  );
}
