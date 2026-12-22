import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { RecipeTitle } from '@/features/titles/RecipeTitle';
import { recipeTitles } from '@/features/titles/titles';
import {
  detectLanguage,
  deviceLanguageTags,
  LANGUAGE_PREFERENCES,
  type LanguagePreference,
} from '@/i18n';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Card, CardGroup, ChoiceSheet, ListRow, Segmented, SwitchRow } from '@/ui';

/** A dish of the built-in list whose two names differ in all three languages. */
const EXAMPLE = {
  title: 'Murgh makhani',
  dishLocalName: null,
  languageOriginal: null,
  titleNames: {},
};

export function DisplaySettings() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { language, preference, setPreference: setLanguagePreference } = useLanguage();
  const { showWwPoints, unitSystem, titleFirst, ingredientPills, setPreference } = usePreferences();
  const [choosing, setChoosing] = useState(false);
  const languageLabel = (option: LanguagePreference) =>
    option === 'system'
      ? t('settings.language.systemCurrent', {
          language: t(`language.${detectLanguage(deviceLanguageTags())}`),
        })
      : t(`language.${option}`);
  const muted = { color: theme.colors.onSurfaceVariant };

  return (
    <>
      <Card>
        <ListRow
          icon="translate"
          title={t('settings.language.title')}
          value={languageLabel(preference)}
          onPress={() => setChoosing(true)}
          testID="settings-language"
        />
      </Card>

      <CardGroup title={t('settings.titles.title')} padded>
        <Text variant="bodyMedium" style={muted}>
          {t('settings.titles.body')}
        </Text>
        <Segmented
          value={titleFirst}
          onChange={(value) => setPreference('titleFirst', value)}
          options={[
            {
              value: 'translated',
              label: t('settings.titles.translated'),
              testID: 'titles-translated',
            },
            { value: 'local', label: t('settings.titles.local'), testID: 'titles-local' },
          ]}
        />
        <View style={styles.example} testID="titles-example">
          <Text variant="labelMedium" style={muted}>
            {t('settings.titles.example')}
          </Text>
          <RecipeTitle titles={recipeTitles(EXAMPLE, null, { language, first: titleFirst })} />
        </View>
      </CardGroup>

      <Card>
        <SwitchRow
          icon="carrot"
          title={t('settings.pills.title')}
          description={t('settings.pills.description')}
          value={ingredientPills}
          onChange={(value) => setPreference('ingredientPills', value)}
          testID="toggle-ingredient-pills"
        />
        <View style={[styles.units, { borderTopColor: theme.colors.outlineVariant }]}>
          <View style={styles.unitsTitle}>
            <Icon source="scale" size={22} color={theme.colors.onSurfaceVariant} />
            <Text variant="bodyLarge" style={styles.medium}>
              {t('settings.display.units')}
            </Text>
          </View>
          <Segmented
            value={unitSystem}
            onChange={(value) => setPreference('unitSystem', value)}
            options={[
              { value: 'metric', label: t('settings.display.metric'), testID: 'units-metric' },
              {
                value: 'imperial',
                label: t('settings.display.imperial'),
                testID: 'units-imperial',
              },
            ]}
          />
        </View>
        <SwitchRow
          divider
          icon="scale-bathroom"
          title={t('settings.display.wwPoints')}
          description={t('settings.display.wwPointsDescription')}
          value={showWwPoints}
          onChange={(value) => setPreference('showWwPoints', value)}
          testID="toggle-ww-points"
        />
      </Card>

      <ChoiceSheet
        visible={choosing}
        title={t('settings.language.title')}
        value={preference}
        options={LANGUAGE_PREFERENCES.map((option) => ({
          value: option,
          label: languageLabel(option),
          testID: `language-${option}`,
        }))}
        onChange={(value) => void setLanguagePreference(value)}
        onDismiss={() => setChoosing(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  example: { gap: spacing.xs },
  units: { padding: spacing.md, gap: 12, borderTopWidth: StyleSheet.hairlineWidth },
  unitsTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  medium: { fontWeight: '500' },
});
