import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { localizedName } from '@/db/repositories/ingredients';
import {
  listOwnFoods,
  OWN_FOOD_CATEGORY,
  updateOwnFood,
  type OwnFood,
} from '@/db/repositories/ownFoods';
import { useAccount } from '@/features/account/useAccount';
import { missingLanguages } from '@/features/ingredients/ownFoods';
import { foodIcon } from '@/features/pantry/foodIcons';
import { SUPPORTED_LANGUAGES, type Language } from '@/i18n/languages';
import { requestTrash } from '@/features/trash/requestTrash';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Card, Chip, EmptyState, ListRow, SelectionBar, StableTextInput, useSelection } from '@/ui';

const CATEGORIES = [
  'vegetable',
  'fruit',
  'herb',
  'spice',
  'dairy',
  'egg',
  'meat',
  'cured_meat',
  'fish',
  'grain',
  'pasta',
  'legume',
  'nut_seed',
  'oil_fat',
  'baking',
  'condiment',
  'beverage',
  OWN_FOOD_CATEGORY,
] as const;
type Category = (typeof CATEGORIES)[number];
const isCategory = (value: string): value is Category =>
  (CATEGORIES as readonly string[]).includes(value);

type Draft = { food: OwnFood; names: Record<Language, string>; category: Category };

/** Ingredients the app added because its list did not have them: names in all languages, kind. */
export default function OwnFoodsScreen() {
  const { t } = useTranslation('pantry');
  const { t: tc } = useTranslation();
  const theme = useTheme();
  const { language } = useLanguage();
  const { email, ready } = useAccount();
  const mutate = useDbMutation();
  const foods = useDbQuery(listOwnFoods);
  const [draft, setDraft] = useState<Draft | null>(null);
  const muted = { color: theme.colors.onSurfaceVariant };
  const sorted = [...foods].sort((a, b) =>
    localizedName(a.names, language).localeCompare(localizedName(b.names, language), language),
  );

  const listed = useMemo(() => foods.map((food) => food.id), [foods]);
  const selection = useSelection(listed);
  const binFoods = (chosen: readonly OwnFood[]) =>
    requestTrash({
      kind: 'food',
      ids: chosen.map((food) => food.id),
      name: chosen[0] ? localizedName(chosen[0].names, language) : undefined,
      note: t('foods.deleteBody', { count: chosen.reduce((sum, food) => sum + food.recipes, 0) }),
      onDone: selection.clear,
    });

  const describe = (food: OwnFood): string => {
    const missing = missingLanguages(food.names);
    if (missing.length > 0) {
      return t('foods.missing', {
        list: missing.map((code) => tc(`language.${code}`)).join(', '),
      });
    }
    return SUPPORTED_LANGUAGES.filter((code) => code !== language)
      .map((code) => food.names[code])
      .join(' · ');
  };

  if (foods.length === 0) {
    return (
      <EmptyState icon="food-variant" title={t('foods.emptyTitle')} body={t('foods.emptyBody')} />
    );
  }
  return (
    <>
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="bodyMedium" style={muted}>
          {ready && email === null ? t('foods.introByHand') : t('foods.intro')}
        </Text>
        <Card>
          {sorted.map((food, index) => (
            <ListRow
              key={food.id}
              divider={index > 0}
              icon={foodIcon(food.category)}
              title={localizedName(food.names, language)}
              description={describe(food)}
              marked={selection.active ? selection.has(food.id) : undefined}
              {...selection.row(food.id, () =>
                setDraft({
                  food,
                  names: {
                    de: food.names.de ?? '',
                    en: food.names.en ?? '',
                    it: food.names.it ?? '',
                  },
                  category: isCategory(food.category) ? food.category : OWN_FOOD_CATEGORY,
                }),
              )}
              testID={`own-food-${index}`}
            />
          ))}
        </Card>
      </ScrollView>
      <SelectionBar
        selection={selection}
        actions={[
          {
            key: 'delete',
            icon: 'delete-outline',
            title: t('dialog.delete'),
            destructive: true,
            onPress: () => binFoods(foods.filter((food) => selection.has(food.id))),
            testID: 'selection-delete',
          },
        ]}
      />

      {draft ? (
        <Portal>
          <Dialog visible onDismiss={() => setDraft(null)} style={styles.dialog}>
            <Dialog.Title>{localizedName(draft.food.names, language)}</Dialog.Title>
            <Dialog.ScrollArea style={styles.scroll}>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
                {SUPPORTED_LANGUAGES.map((code) => (
                  <View key={code}>
                    <StableTextInput
                      label={tc(`language.${code}`)}
                      value={draft.names[code]}
                      onChangeText={(text) =>
                        setDraft((now) =>
                          now ? { ...now, names: { ...now.names, [code]: text } } : now,
                        )
                      }
                      testID={`own-food-name-${code}`}
                    />
                    {draft.food.aiNames.includes(code) &&
                    draft.names[code] === draft.food.names[code] ? (
                      <HelperText type="info">{t('foods.byAi')}</HelperText>
                    ) : null}
                  </View>
                ))}
                <Text variant="labelLarge">{t('foods.category')}</Text>
                <View style={styles.chips}>
                  {CATEGORIES.map((category) => (
                    <Chip
                      key={category}
                      compact
                      selected={draft.category === category}
                      onPress={() => setDraft((now) => (now ? { ...now, category } : now))}
                      testID={`own-food-category-${category}`}
                    >
                      {t(`foods.categories.${category}`)}
                    </Chip>
                  ))}
                </View>
                <Text variant="bodySmall" style={muted}>
                  {t('foods.unknownFacts')}
                </Text>
              </ScrollView>
            </Dialog.ScrollArea>
            <Dialog.Actions>
              <Button
                textColor={theme.colors.error}
                onPress={() => {
                  setDraft(null);
                  binFoods([draft.food]);
                }}
                style={styles.delete}
                testID="own-food-delete"
              >
                {t('dialog.delete')}
              </Button>
              <Button onPress={() => setDraft(null)}>{t('dialog.cancel')}</Button>
              <Button
                disabled={SUPPORTED_LANGUAGES.every((code) => draft.names[code].trim() === '')}
                onPress={() => {
                  mutate((db) =>
                    updateOwnFood(db, draft.food.id, {
                      names: draft.names,
                      category: draft.category,
                    }),
                  );
                  setDraft(null);
                }}
                testID="own-food-save"
              >
                {t('dialog.save')}
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
  dialog: { maxHeight: '90%' },
  scroll: { paddingHorizontal: 0 },
  form: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  delete: { marginRight: 'auto' },
});
