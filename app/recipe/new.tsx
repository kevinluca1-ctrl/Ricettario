import { router } from 'expo-router';
import { useCallback, useState } from 'react';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { listHabitRows } from '@/db/repositories/dishes';
import { createRecipe } from '@/db/repositories/recipes';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { numberToInput } from '@/features/recipes/format';
import { toFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import { usualServings } from '@/features/suggestions/archiveHabits';
import { useLanguage } from '@/i18n/LanguageProvider';

export default function NewRecipeScreen() {
  const { language } = useLanguage();
  const db = useDb();
  const mutate = useDbMutation();
  // A new recipe starts with the servings most of the user's recipes have (F58).
  const [initialValues] = useState(() => {
    const values = toFormValues(null, language);
    const servings = usualServings(listHabitRows(db));
    return servings === null ? values : { ...values, servings: numberToInput(servings, language) };
  });

  const onSubmit = useCallback(
    (input: RecipeInput) => {
      const id = mutate((db) => createRecipe(db, input, { languageOriginal: language }));
      router.replace({ pathname: '/recipe/[id]', params: { id } });
    },
    [mutate, language],
  );

  return <RecipeForm initialValues={initialValues} onSubmit={onSubmit} />;
}
