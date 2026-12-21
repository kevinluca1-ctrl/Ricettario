import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, HelperText, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { listPlaces, listThemes } from '@/db/repositories/atlas';
import { listIngredients } from '@/db/repositories/ingredients';
import { getRecipe, toRecipeInput, updateRecipe } from '@/db/repositories/recipes';
import { listTerms } from '@/db/repositories/terms';
import { useAccount } from '@/features/account/useAccount';
import { enrichWithAi, type AiError } from '@/features/import/ai/aiClient';
import { enrichCatalog } from '@/features/import/enrichCatalog';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { enrichInputFor, fillGaps } from '@/features/recipes/fillWithAi';
import { toFormValues, type RecipeFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import type { SuggestedBy } from '@/features/suggestions/useFormSuggestions';
import { useLanguage } from '@/i18n/LanguageProvider';
import { deletePhotoFiles } from '@/lib/photoFiles';
import { spacing } from '@/theme';

type Fill =
  | { status: 'asking' }
  | { status: 'error'; error: AiError }
  | { status: 'ready'; values: RecipeFormValues; suggested: SuggestedBy };

/**
 * Edit a saved recipe. With `ai=1` (menu: "Fill in details with AI", Phase 4b) the AI is asked
 * first and its answer fills only the empty fields, each marked as a suggestion; nothing is
 * saved before the user taps Save.
 */
export default function EditRecipeScreen() {
  const { id, ai } = useLocalSearchParams<{ id: string; ai?: string }>();
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const db = useDb();
  const mutate = useDbMutation();
  const { email } = useAccount();
  // Read once: the form owns the values while editing.
  const [base] = useState(() => {
    const detail = getRecipe(db, id);
    return detail
      ? {
          values: toFormValues(toRecipeInput(detail), language),
          ingredientNames: detail.ingredients.map((row) => row.rawText),
        }
      : null;
  });
  // Set only when an answer arrives or on retry; "asking" and "signed out" are derived.
  const [answer, setAnswer] = useState<Fill | null>(null);
  const wantsAi = ai === '1' && base !== null;

  useEffect(() => {
    if (!wantsAi || !base || email === null || answer !== null) return;
    let active = true;
    void enrichWithAi(
      enrichInputFor(base.values, language, enrichCatalog(db, language), base.ingredientNames),
    ).then((result) => {
      if (!active) return;
      if (!result.ok) {
        setAnswer({ status: 'error', error: result.error });
        return;
      }
      const catalog = {
        ingredients: listIngredients(db),
        terms: listTerms(db),
        places: listPlaces(db),
        themes: listThemes(db),
      };
      const filled = fillGaps(base.values, result.data, language, catalog);
      setAnswer({ status: 'ready', values: filled.values, suggested: filled.suggested });
    });
    return () => {
      active = false;
    };
  }, [wantsAi, base, db, email, language, answer]);

  const fill: Fill | null = !wantsAi
    ? null
    : email === null
      ? { status: 'error', error: 'ai_sign_in' }
      : (answer ?? { status: 'asking' });

  const onSubmit = useCallback(
    (input: RecipeInput) => {
      const { removedPhotoUris } = mutate((tx) => updateRecipe(tx, id, input));
      deletePhotoFiles(removedPhotoUris);
      router.back();
    },
    [mutate, id],
  );

  if (!base) {
    return (
      <View style={styles.center}>
        <Text variant="bodyLarge">{t('detail.notFound')}</Text>
      </View>
    );
  }
  if (fill?.status === 'asking') {
    return (
      <View style={styles.center} testID="fill-asking">
        <ActivityIndicator />
        <Text variant="bodyLarge">{t('fillAi.asking')}</Text>
      </View>
    );
  }
  if (fill?.status === 'error') {
    return (
      <View style={styles.center}>
        <HelperText type="error" testID="fill-error">
          {t(`import.errors.${fill.error}`)}
        </HelperText>
        <Button mode="contained" onPress={() => setAnswer(null)} testID="fill-retry">
          {t('fillAi.retry')}
        </Button>
        <Button onPress={() => router.back()} testID="fill-back">
          {t('fillAi.back')}
        </Button>
      </View>
    );
  }
  const suggested = fill?.suggested ?? {};
  const filledSome = Object.keys(suggested).length > 0;
  return (
    <RecipeForm
      key={fill ? 'filled' : 'plain'}
      initialValues={fill?.values ?? base.values}
      initialSuggested={suggested}
      unsaved={filledSome}
      onSubmit={onSubmit}
      header={
        fill ? (
          <Text variant="bodySmall" testID="fill-note">
            {filledSome ? t('fillAi.note') : t('fillAi.nothing')}
          </Text>
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.lg,
  },
});
