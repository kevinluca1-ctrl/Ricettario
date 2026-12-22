// The languages of a recipe, under its title: tap one to read it, or open the sheet to translate,
// correct or see where a translation came from.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { getProfile } from '@/db/repositories/profile';
import { setOriginalLanguage } from '@/db/repositories/translations';
import { targetParams, translationLanguages } from '@/features/import/target';
import { cookingLanguagesFirst } from '@/features/profile/home';
import { useLanguage } from '@/i18n/LanguageProvider';
import { SUPPORTED_LANGUAGES, type Language } from '@/i18n/languages';
import { spacing } from '@/theme';
import { BottomSheet, Chip, ListRow, Segmented } from '@/ui';

import type { RecipeView } from '../useRecipeView';

type Props = { recipeId: string; view: RecipeView };

export function RecipeLanguages({ recipeId, view }: Props) {
  const { t } = useTranslation('recipes');
  const { t: tc } = useTranslation();
  const theme = useTheme();
  const { language: appLanguage } = useLanguage();
  const mutate = useDbMutation();
  const [open, setOpen] = useState(false);
  const cooking = useDbQuery(getProfile).languages;
  const { original, languages, language, current } = view;
  // Suggests a language the recipe does not have yet.
  const others = translationLanguages(original, appLanguage);
  const importTo =
    others.find((option) => !languages.some((row) => row.language === option)) ?? others[0];
  const muted = { color: theme.colors.onSurfaceVariant };

  const translate = (to: Language) => {
    setOpen(false);
    // Shown as soon as it is saved.
    view.choose(to);
    router.push({ pathname: '/recipe/[id]/translate', params: { id: recipeId, to } });
  };
  const describe = (option: Language): string => {
    if (option === original) return t('languages.original');
    const row = languages.find((item) => item.language === option);
    if (!row) return t('languages.none');
    if (row.missing > 0) return t('languages.missing', { count: row.missing });
    return row.fromAi ? t('languages.byAi') : t('languages.byUser');
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.chips}>
        {original ? (
          <Chip
            compact
            selected={language === original}
            onPress={() => view.choose(original)}
            testID={`recipe-language-${original}`}
          >
            {tc(`language.${original}`)}
          </Chip>
        ) : null}
        {languages.map((row) => (
          <Chip
            key={row.language}
            compact
            selected={language === row.language}
            onPress={() => view.choose(row.language)}
            testID={`recipe-language-${row.language}`}
          >
            {tc(`language.${row.language}`)}
          </Chip>
        ))}
        <Chip
          compact
          icon="translate"
          opensMenu
          onPress={() => setOpen(true)}
          accessibilityLabel={t('languages.title')}
          testID="recipe-languages"
        >
          {languages.length < SUPPORTED_LANGUAGES.length - 1
            ? t('languages.translate')
            : t('languages.title')}
        </Chip>
      </View>
      {current && current.missing > 0 ? (
        <View style={styles.update} testID="translation-incomplete">
          <Text variant="bodySmall" style={[styles.flex, muted]}>
            {t('languages.missing', { count: current.missing })}
          </Text>
          <Button compact onPress={() => translate(current.language)} testID="translation-update">
            {t('languages.update')}
          </Button>
        </View>
      ) : null}

      <BottomSheet visible={open} onDismiss={() => setOpen(false)} title={t('languages.title')}>
        {cookingLanguagesFirst(SUPPORTED_LANGUAGES, cooking).map((option, index) => (
          <ListRow
            key={option}
            divider={index > 0}
            icon={
              option === original
                ? 'file-document-outline'
                : languages.some((row) => row.language === option)
                  ? 'pencil-outline'
                  : 'translate'
            }
            title={tc(`language.${option}`)}
            description={describe(option)}
            onPress={option === original ? undefined : () => translate(option)}
            testID={`languages-${option}`}
          />
        ))}
        {importTo ? (
          <ListRow
            divider
            icon="file-import-outline"
            title={t('translate.import')}
            description={t('translate.importHint')}
            onPress={() => {
              setOpen(false);
              router.push({
                pathname: '/recipe/import',
                params: targetParams({ kind: 'translation', of: recipeId, to: importTo }),
              });
            }}
            testID="languages-import"
          />
        ) : null}
        <View style={styles.written}>
          <Text variant="labelLarge">{t('languages.writtenIn')}</Text>
          <Segmented
            value={original ?? ''}
            onChange={(option) => {
              if (option !== '') mutate((db) => setOriginalLanguage(db, recipeId, option));
            }}
            options={SUPPORTED_LANGUAGES.map((option) => ({
              value: option,
              label: tc(`language.${option}`),
              testID: `written-in-${option}`,
            }))}
          />
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.md, paddingTop: 12, gap: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  update: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  written: { padding: spacing.md, gap: spacing.sm },
  flex: { flex: 1 },
});
