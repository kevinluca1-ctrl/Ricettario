import { useTranslation } from 'react-i18next';

import { AccountSection } from '@/features/account/AccountSection';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { CardGroup, SwitchRow } from '@/ui';

export function OnlineSettings() {
  const { t } = useTranslation();
  const { onlineSuggestions, aiOnImport, aiDietConsent, speechService, setPreference } =
    usePreferences();
  return (
    <>
      <AccountSection />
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
          icon="food-apple-outline"
          title={t('settings.online.aiDiet')}
          description={t('settings.online.aiDietDescription')}
          value={aiDietConsent === 'yes'}
          onChange={(value) => setPreference('aiDietConsent', value ? 'yes' : 'no')}
          testID="toggle-ai-diet"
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
    </>
  );
}
