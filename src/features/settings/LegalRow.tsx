import { Linking } from 'react-native';
import { useTranslation } from 'react-i18next';

import { legalUrl } from '@/lib/project';
import { ListRow } from '@/ui';

/**
 * Opens the page that names who is responsible for the app. Nothing in a copy that has no such page
 * (docs/PRIVACY.md); a release cannot be built without it.
 */
export function LegalRow({ divider = false }: { divider?: boolean }) {
  const { t, i18n } = useTranslation();
  const url = legalUrl(i18n.language);
  if (!url) return null;
  return (
    <ListRow
      divider={divider}
      icon="card-account-mail-outline"
      title={t('settings.about.legal')}
      description={t('settings.about.legalDescription')}
      onPress={() => void Linking.openURL(url)}
      testID="legal-notice"
    />
  );
}
