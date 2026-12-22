import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import {
  detectLanguage,
  deviceLanguageTags,
  LANGUAGE_PREFERENCES,
  type LanguagePreference,
} from '@/i18n';
import { useDbQuery } from '@/db/DatabaseProvider';
import { listUnnamed } from '@/db/repositories/ownFoods';
import { LOOKUP_REGIONS } from '@/features/barcode/regions';
import { DietProfileSection } from '@/features/diets/DietProfileSection';
import { AccountSection } from '@/features/account/AccountSection';
import { AutoBackupSection } from '@/features/backup/AutoBackupSection';
import { BackupSection } from '@/features/backup/BackupSection';
import { PhotoHealthSection } from '@/features/photos/PhotoHealthSection';
import { ProfileCard } from '@/features/profile/ProfileCard';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Card, CardGroup, ChoiceSheet, ListRow, Segmented, SwitchRow, Wordmark } from '@/ui';

type Sheet = 'language' | 'region' | null;

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { t: tp } = useTranslation('pantry');
  const theme = useTheme();
  const unnamed = useDbQuery(listUnnamed).filter((item) => item.kind === 'ingredient').length;
  const foodsTitle = tp('foods.title');
  const foodsInfo = unnamed > 0 ? tp('foods.unnamed', { count: unnamed }) : tp('foods.description');
  const { preference, setPreference: setLanguagePreference } = useLanguage();
  const {
    showWwPoints,
    unitSystem,
    onlineSuggestions,
    aiOnImport,
    speechService,
    askPriceOnCheck,
    scanRegion,
    householdItems,
    setPreference,
  } = usePreferences();
  const [sheet, setSheet] = useState<Sheet>(null);
  const languageLabel = (option: LanguagePreference) =>
    option === 'system'
      ? t('settings.language.systemCurrent', {
          language: t(`language.${detectLanguage(deviceLanguageTags())}`),
        })
      : t(`language.${option}`);

  return (
    <>
      <ScrollView contentContainerStyle={styles.container}>
        <ProfileCard />

        <CardGroup title={t('settings.display.title')}>
          <ListRow
            icon="translate"
            title={t('settings.language.title')}
            value={languageLabel(preference)}
            onPress={() => setSheet('language')}
            testID="settings-language"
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
        </CardGroup>

        <DietProfileSection />

        <CardGroup title={t('settings.shopping.title')}>
          <ListRow
            icon="tag-multiple-outline"
            title={t('settings.shopping.prices')}
            description={t('settings.shopping.pricesDescription')}
            onPress={() => router.push('/pantry/prices')}
            testID="settings-prices"
          />
          <ListRow
            divider
            icon="food-variant"
            title={foodsTitle}
            description={foodsInfo}
            onPress={() => router.push('/pantry/foods')}
            testID="settings-foods"
          />
          <SwitchRow
            divider
            icon="tag-outline"
            title={t('settings.shopping.askPrice')}
            description={t('settings.shopping.askPriceDescription')}
            value={askPriceOnCheck}
            onChange={(value) => setPreference('askPriceOnCheck', value)}
            testID="toggle-ask-price"
          />
          <SwitchRow
            divider
            icon="spray-bottle"
            title={t('settings.shopping.household')}
            description={t('settings.shopping.householdDescription')}
            value={householdItems === 'on'}
            onChange={(value) => setPreference('householdItems', value ? 'on' : 'off')}
            testID="toggle-household"
          />
          <ListRow
            divider
            icon="barcode-scan"
            title={t('settings.shopping.region')}
            description={t('settings.shopping.regionDescription')}
            value={tp(`regions.${scanRegion}`)}
            onPress={() => setSheet('region')}
            testID="settings-region"
          />
        </CardGroup>

        <CardGroup title={t('settings.online.title')}>
          <SwitchRow
            icon="web"
            title={t('settings.online.suggestions')}
            description={t('settings.online.suggestionsDescription')}
            value={onlineSuggestions}
            onChange={(value) => {
              setPreference('onlineSuggestions', value);
              setPreference('onlineNoticeSeen', true);
            }}
            testID="toggle-online-suggestions"
          />
          <SwitchRow
            divider
            icon="creation-outline"
            title={t('settings.online.aiOnImport')}
            description={t('settings.online.aiOnImportDescription')}
            value={aiOnImport}
            onChange={(value) => setPreference('aiOnImport', value)}
            testID="toggle-ai-on-import"
          />
          <SwitchRow
            divider
            icon="microphone-outline"
            title={t('settings.online.speechService')}
            description={t('settings.online.speechServiceDescription')}
            value={speechService}
            onChange={(value) => setPreference('speechService', value)}
            testID="toggle-speech-service"
          />
        </CardGroup>

        <AccountSection />

        <CardGroup title={t('settings.backup.dataTitle')}>
          <BackupSection />
          <AutoBackupSection />
          <PhotoHealthSection />
          <ListRow
            divider
            icon="delete-outline"
            title={t('trash.title')}
            description={t('trash.entry')}
            onPress={() => router.push('/trash')}
            testID="settings-trash"
          />
        </CardGroup>

        <Card>
          <ListRow
            icon="map-marker-path"
            title={t('settings.about.tour')}
            description={t('settings.about.tourDescription')}
            onPress={() => router.push('/tour')}
            testID="settings-tour"
          />
          <ListRow
            divider
            icon="shield-lock-outline"
            title={t('privacy.title')}
            description={t('privacy.entry')}
            onPress={() => router.push('/privacy')}
            testID="settings-privacy"
          />
        </Card>

        <CardGroup title={t('settings.about.title')} padded>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('settings.about.nutrition')}
          </Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('settings.about.barcodes')}
          </Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('settings.about.photos')}
          </Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('settings.about.version', { version: Constants.expoConfig?.version ?? '' })}
          </Text>
        </CardGroup>

        <View style={styles.dedication} testID="settings-dedication">
          <Wordmark width={180} />
          <Icon source="heart" size={22} color={theme.colors.primary} />
          <Text variant="titleMedium" style={styles.center}>
            {t('settings.about.dedication')}
          </Text>
          <Text
            variant="bodyMedium"
            style={[styles.center, { color: theme.colors.onSurfaceVariant }]}
          >
            {t('settings.about.dedicationBody')}
          </Text>
        </View>
        <Text
          variant="bodySmall"
          style={[styles.center, { color: theme.colors.onSurfaceVariant }]}
          testID="settings-copyright"
        >
          {COPYRIGHT}
        </Text>
      </ScrollView>
      <ChoiceSheet
        visible={sheet === 'language'}
        title={t('settings.language.title')}
        value={preference}
        options={LANGUAGE_PREFERENCES.map((option) => ({
          value: option,
          label: languageLabel(option),
          testID: `language-${option}`,
        }))}
        onChange={(value) => void setLanguagePreference(value)}
        onDismiss={() => setSheet(null)}
      />
      <ChoiceSheet
        visible={sheet === 'region'}
        title={t('settings.shopping.region')}
        value={scanRegion}
        options={LOOKUP_REGIONS.map((region) => ({
          value: region,
          label: tp(`regions.${region}`),
          testID: `settings-region-${region}`,
        }))}
        onChange={(region) => setPreference('scanRegion', region)}
        onDismiss={() => setSheet(null)}
      />
    </>
  );
}

/** A name and a year: the same in every language. */
const COPYRIGHT = '© KEVIN L. FULKS-ANGIUS · 2026';

const styles = StyleSheet.create({
  container: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
  units: {
    padding: spacing.md,
    gap: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  unitsTitle: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  dedication: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg },
  center: { alignSelf: 'stretch', textAlign: 'center' },
  medium: { fontWeight: '500' },
});
