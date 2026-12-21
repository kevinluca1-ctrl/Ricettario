import { router } from 'expo-router';
import Constants from 'expo-constants';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Chip, List, RadioButton, Switch } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import {
  detectLanguage,
  deviceLanguageTags,
  isLanguagePreference,
  LANGUAGE_PREFERENCES,
} from '@/i18n';
import { LOOKUP_REGIONS, type LookupRegion } from '@/features/barcode/regions';
import { AccountSection } from '@/features/account/AccountSection';
import { BackupSection } from '@/features/backup/BackupSection';
import { PhotoHealthSection } from '@/features/photos/PhotoHealthSection';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const { preference, setPreference: setLanguagePreference } = useLanguage();
  const {
    showWwPoints,
    unitSystem,
    onlineSuggestions,
    aiOnImport,
    askPriceOnCheck,
    scanRegion,
    householdItems,
    setPreference,
  } = usePreferences();
  const systemLanguage = detectLanguage(deviceLanguageTags());

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <List.Section>
        <List.Subheader>{t('settings.language.title')}</List.Subheader>
        <List.Item
          title={t('settings.language.description')}
          titleNumberOfLines={3}
          titleStyle={styles.description}
        />
        <RadioButton.Group
          value={preference}
          onValueChange={(value) => {
            if (isLanguagePreference(value)) void setLanguagePreference(value);
          }}
        >
          {LANGUAGE_PREFERENCES.map((option) => (
            <RadioButton.Item
              key={option}
              value={option}
              testID={`language-${option}`}
              label={
                option === 'system'
                  ? t('settings.language.systemCurrent', {
                      language: t(`language.${systemLanguage}`),
                    })
                  : t(`language.${option}`)
              }
            />
          ))}
        </RadioButton.Group>
      </List.Section>
      <List.Section>
        <List.Subheader>{t('settings.display.title')}</List.Subheader>
        <List.Item
          title={t('settings.display.units')}
          left={(props) => <List.Icon {...props} icon="scale" />}
        />
        <RadioButton.Group
          value={unitSystem}
          onValueChange={(value) => {
            if (value === 'metric' || value === 'imperial') setPreference('unitSystem', value);
          }}
        >
          <RadioButton.Item
            label={t('settings.display.metric')}
            value="metric"
            testID="units-metric"
          />
          <RadioButton.Item
            label={t('settings.display.imperial')}
            value="imperial"
            testID="units-imperial"
          />
        </RadioButton.Group>
        <List.Item
          title={t('settings.display.wwPoints')}
          description={t('settings.display.wwPointsDescription')}
          descriptionNumberOfLines={6}
          left={(props) => <List.Icon {...props} icon="scale-bathroom" />}
          right={() => (
            <Switch
              value={showWwPoints}
              onValueChange={(value) => setPreference('showWwPoints', value)}
              testID="toggle-ww-points"
            />
          )}
        />
      </List.Section>
      <List.Section>
        <List.Subheader>{t('settings.online.title')}</List.Subheader>
        <List.Item
          title={t('settings.online.suggestions')}
          description={t('settings.online.suggestionsDescription')}
          descriptionNumberOfLines={6}
          left={(props) => <List.Icon {...props} icon="web" />}
          right={() => (
            <Switch
              value={onlineSuggestions}
              onValueChange={(value) => {
                setPreference('onlineSuggestions', value);
                setPreference('onlineNoticeSeen', true);
              }}
              testID="toggle-online-suggestions"
            />
          )}
        />
        <List.Item
          title={t('settings.online.aiOnImport')}
          description={t('settings.online.aiOnImportDescription')}
          descriptionNumberOfLines={6}
          left={(props) => <List.Icon {...props} icon="creation-outline" />}
          right={() => (
            <Switch
              value={aiOnImport}
              onValueChange={(value) => setPreference('aiOnImport', value)}
              testID="toggle-ai-on-import"
            />
          )}
        />
      </List.Section>
      <List.Section>
        <List.Subheader>{t('settings.shopping.title')}</List.Subheader>
        <List.Item
          title={t('settings.shopping.askPrice')}
          description={t('settings.shopping.askPriceDescription')}
          descriptionNumberOfLines={5}
          left={(props) => <List.Icon {...props} icon="tag-outline" />}
          right={() => (
            <Switch
              value={askPriceOnCheck}
              onValueChange={(value) => setPreference('askPriceOnCheck', value)}
              testID="toggle-ask-price"
            />
          )}
        />
        <List.Item
          title={t('settings.shopping.household')}
          description={t('settings.shopping.householdDescription')}
          descriptionNumberOfLines={6}
          left={(props) => <List.Icon {...props} icon="spray-bottle" />}
          right={() => (
            <Switch
              value={householdItems === 'on'}
              onValueChange={(value) => setPreference('householdItems', value ? 'on' : 'off')}
              testID="toggle-household"
            />
          )}
        />
        <List.Item
          title={t('settings.shopping.prices')}
          description={t('settings.shopping.pricesDescription')}
          left={(props) => <List.Icon {...props} icon="tag-multiple-outline" />}
          right={(props) => <List.Icon {...props} icon="chevron-right" />}
          onPress={() => router.push('/pantry/prices')}
          testID="settings-prices"
        />
        <List.Item
          title={t('settings.shopping.region')}
          description={t('settings.shopping.regionDescription')}
          descriptionNumberOfLines={5}
          left={(props) => <List.Icon {...props} icon="earth" />}
        />
        <RegionChips
          value={scanRegion}
          onChange={(region) => setPreference('scanRegion', region)}
        />
      </List.Section>
      <AccountSection />
      <BackupSection />
      <PhotoHealthSection />
      <List.Section>
        <List.Subheader>{t('settings.about.title')}</List.Subheader>
        <List.Item
          title={t('settings.about.nutrition')}
          titleNumberOfLines={8}
          titleStyle={styles.description}
          left={(props) => <List.Icon {...props} icon="database-outline" />}
        />
        <List.Item
          title={t('settings.about.barcodes')}
          titleNumberOfLines={4}
          titleStyle={styles.description}
          left={(props) => <List.Icon {...props} icon="barcode" />}
        />
        <List.Item
          title={t('settings.about.version', { version: Constants.expoConfig?.version ?? '' })}
          left={(props) => <List.Icon {...props} icon="information-outline" />}
        />
      </List.Section>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingVertical: spacing.sm,
  },
  description: {
    opacity: 0.75,
  },
});

function RegionChips({
  value,
  onChange,
}: {
  value: LookupRegion;
  onChange: (region: LookupRegion) => void;
}) {
  const { t } = useTranslation('pantry');
  return (
    <View style={regionStyles.chips}>
      {LOOKUP_REGIONS.map((region) => (
        <Chip
          key={region}
          selected={value === region}
          showSelectedOverlay
          onPress={() => onChange(region)}
          testID={`settings-region-${region}`}
        >
          {t(`regions.${region}`)}
        </Chip>
      ))}
    </View>
  );
}

const regionStyles = StyleSheet.create({
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 16,
    paddingBottom: 8,
  },
});
