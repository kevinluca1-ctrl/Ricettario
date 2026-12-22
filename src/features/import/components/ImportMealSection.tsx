import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';
import { StableTextInput } from '@/ui';

import type { AiError } from '../ai/aiClient';
import type { MealSummary } from '../mealDb';
import { SignInHint } from './SignInHint';

type Props = {
  initialQuery?: string;
  loading: boolean;
  signedIn: boolean;
  /** Null before the first search. */
  results: readonly MealSummary[] | null;
  error: AiError | null;
  onSearch: (query: string) => void;
  onPick: (id: string) => void;
  /** Nothing found: let the AI write it. */
  onDraftInstead: () => void;
  onOpenSettings: () => void;
};

/** "Find a tested recipe": search TheMealDB, pick a result, review it as a draft. */
export function ImportMealSection({
  initialQuery = '',
  loading,
  signedIn,
  results,
  error,
  onSearch,
  onPick,
  onDraftInstead,
  onOpenSettings,
}: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [query, setQuery] = useState(initialQuery);
  const muted = { color: theme.colors.onSurfaceVariant };

  return (
    <View style={styles.section} testID="import-meals">
      <Text variant="bodySmall" style={muted}>
        {t('import.meals.body')}
      </Text>
      {signedIn ? (
        <>
          <StableTextInput
            mode="outlined"
            label={t('import.meals.label')}
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            disabled={loading}
            testID="import-meal-query"
          />
          <Button
            mode="outlined"
            icon="magnify"
            loading={loading}
            disabled={loading || query.trim().length < 2}
            onPress={() => onSearch(query.trim())}
            testID="import-meal-search"
          >
            {loading ? t('import.meals.searching') : t('import.meals.search')}
          </Button>
        </>
      ) : (
        <SignInHint onOpenSettings={onOpenSettings} testID="import-meals-sign-in-hint" />
      )}
      {error ? (
        <HelperText type="error" testID="import-meal-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}
      {results && results.length === 0 && !error ? (
        <>
          <Text variant="bodySmall" style={muted} testID="import-meal-empty">
            {t('import.meals.noResults')}
          </Text>
          <Button icon="creation-outline" onPress={onDraftInstead} testID="import-meal-draft">
            {t('start.draft.title')}
          </Button>
        </>
      ) : null}
      {results?.map((meal) => (
        <Pressable
          key={meal.id}
          onPress={() => onPick(meal.id)}
          accessibilityRole="button"
          style={styles.result}
          testID={`import-meal-${meal.id}`}
        >
          {meal.thumb ? (
            <Image source={{ uri: meal.thumb }} style={styles.thumb} contentFit="cover" />
          ) : (
            <View style={styles.thumb} />
          )}
          <View style={styles.resultText}>
            <Text variant="bodyLarge">{meal.name}</Text>
            <Text variant="bodySmall" style={muted}>
              {[meal.area, meal.category].filter(Boolean).join(', ')}
            </Text>
          </View>
        </Pressable>
      ))}
      {results && results.length > 0 ? (
        <Text variant="labelSmall" style={muted}>
          {t('import.meals.credit')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  thumb: { width: 56, height: 56, borderRadius: radius.sm },
  resultText: { flex: 1 },
});
