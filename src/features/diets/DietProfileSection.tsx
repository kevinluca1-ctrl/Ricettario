// Settings: the diets the user follows and the allergens they avoid (F47). Both narrow the
// recipe list and Discover, as a filter that can be removed there.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery } from '@/db/DatabaseProvider';
import { localizedName } from '@/db/repositories/ingredients';
import { listDietDefinitions } from '@/db/repositories/nutrition';
import { ALLERGENS } from '@/db/schema/types';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { BottomSheet, CardGroup, Chip, ListRow } from '@/ui';

const toggled = <T,>(list: readonly T[], item: T): T[] =>
  list.includes(item) ? list.filter((other) => other !== item) : [...list, item];

export function DietProfileSection() {
  const { t } = useTranslation();
  const { t: tr } = useTranslation('recipes');
  const theme = useTheme();
  const { language } = useLanguage();
  const { dietProfile, avoidAllergens, setPreference } = usePreferences();
  const rules = useCatalogQuery('dietDefinitions', listDietDefinitions);
  const [sheet, setSheet] = useState<'diets' | 'allergens' | null>(null);
  const diets = rules
    .map((rule) => ({ id: rule.id, label: localizedName(rule.names, language) }))
    .sort((a, b) => a.label.localeCompare(b.label));
  const dietText = diets
    .filter((diet) => dietProfile.includes(diet.id))
    .map((diet) => diet.label)
    .join(', ');
  const allergenText = avoidAllergens
    .map((allergen) => tr(`diets.allergens.${allergen}`))
    .join(', ');

  return (
    <>
      <CardGroup title={t('settings.diet.title')}>
        <ListRow
          icon="food-apple-outline"
          title={t('settings.diet.diets')}
          description={dietText || t('settings.diet.none')}
          onPress={() => setSheet('diets')}
          testID="settings-diets"
        />
        <ListRow
          divider
          icon="alert-circle-outline"
          title={t('settings.diet.allergens')}
          description={allergenText || t('settings.diet.none')}
          onPress={() => setSheet('allergens')}
          testID="settings-allergens"
        />
      </CardGroup>
      <BottomSheet
        visible={sheet !== null}
        title={sheet === 'allergens' ? t('settings.diet.allergens') : t('settings.diet.diets')}
        onDismiss={() => setSheet(null)}
        footer={
          <Button mode="contained" onPress={() => setSheet(null)} testID="diet-profile-done">
            {t('settings.diet.done')}
          </Button>
        }
      >
        <ScrollView contentContainerStyle={styles.sheet}>
          <View style={styles.chips}>
            {sheet === 'allergens'
              ? ALLERGENS.map((allergen) => (
                  <Chip
                    key={allergen}
                    selected={avoidAllergens.includes(allergen)}
                    onPress={() =>
                      setPreference('avoidAllergens', toggled(avoidAllergens, allergen))
                    }
                    testID={`avoid-${allergen}`}
                  >
                    {tr(`diets.allergens.${allergen}`)}
                  </Chip>
                ))
              : diets.map((diet) => (
                  <Chip
                    key={diet.id}
                    selected={dietProfile.includes(diet.id)}
                    onPress={() => setPreference('dietProfile', toggled(dietProfile, diet.id))}
                    testID={`profile-${diet.id}`}
                  >
                    {diet.label}
                  </Chip>
                ))}
          </View>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {sheet === 'allergens' ? t('settings.diet.allergenNote') : t('settings.diet.dietNote')}
          </Text>
        </ScrollView>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  sheet: { paddingHorizontal: spacing.md, paddingBottom: spacing.md, gap: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
