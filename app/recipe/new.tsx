import { router } from 'expo-router';
import { useCallback, useState } from 'react';

import { useDbMutation } from '@/db/DatabaseProvider';
import { createRecipe } from '@/db/repositories/recipes';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import { useLanguage } from '@/i18n/LanguageProvider';

export default function NewRecipeScreen() {
  const { language } = useLanguage();
  const mutate = useDbMutation();
  const [initialValues] = useState(() => toFormValues(null, language));

  const onSubmit = useCallback(
    (input: RecipeInput) => {
      const id = mutate((db) => createRecipe(db, input, { languageOriginal: language }));
      router.replace({ pathname: '/recipe/[id]', params: { id } });
    },
    [mutate, language],
  );

  return <RecipeForm initialValues={initialValues} onSubmit={onSubmit} />;
}
