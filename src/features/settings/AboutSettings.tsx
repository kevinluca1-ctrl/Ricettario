import Constants from 'expo-constants';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { CardGroup } from '@/ui';

const SOURCES = ['nutrition', 'barcodes', 'photos'] as const;

export function AboutSettings() {
  const { t } = useTranslation();
  return (
    <CardGroup title={t('settings.about.title')} padded>
      {SOURCES.map((key) => (
        <Text key={key} variant="bodyMedium">
          {t(`settings.about.${key}`)}
        </Text>
      ))}
      <Text variant="bodyMedium">
        {t('settings.about.version', { version: Constants.expoConfig?.version ?? '' })}
      </Text>
    </CardGroup>
  );
}
