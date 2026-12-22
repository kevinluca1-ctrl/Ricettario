import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { getRecipe, toRecipeInput, updateRecipe } from '@/db/repositories/recipes';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import { useLanguage } from '@/i18n/LanguageProvider';
import { deletePhotoFiles } from '@/lib/photoFiles';

/**
 * Edit a saved recipe. With `ai=1` (menu: "Fill in details with AI", ADR-0009) the form asks the
 * AI right away; its answer fills only the empty fields, as suggestions, and nothing is saved
 * before the user taps Save.
 */
export default function EditRecipeScreen() {
  const { id, ai } = useLocalSearchParams<{ id: string; ai?: string }>();
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const db = useDb();
  const mutate = useDbMutation();
  // Read once: the form owns the values while editing.
  const [values] = useState(() => {
    const detail = getRecipe(db, id);
    return detail ? toFormValues(toRecipeInput(detail), language) : null;
  });

  const onSubmit = useCallback(
    (input: RecipeInput) => {
      const { removedPhotoUris } = mutate((tx) => updateRecipe(tx, id, input));
      deletePhotoFiles(removedPhotoUris);
      router.back();
    },
    [mutate, id],
  );

  if (!values) {
    return (
      <View style={styles.center}>
        <Text variant="bodyLarge">{t('detail.notFound')}</Text>
      </View>
    );
  }
  return <RecipeForm initialValues={values} autoFill={ai === '1'} onSubmit={onSubmit} />;
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
