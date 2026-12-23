import { Linking } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { UpdateSection } from '@/features/updates/UpdateSection';
import { ISSUES_URL, REPOSITORY_URL } from '@/lib/project';
import { CardGroup, ListRow } from '@/ui';

const SOURCES = ['nutrition', 'barcodes', 'photos'] as const;

export function AboutSettings() {
  const { t } = useTranslation();
  return (
    <>
      <UpdateSection />
      <CardGroup title={t('settings.about.contact')}>
        <ListRow
          icon="message-alert-outline"
          title={t('settings.about.report')}
          description={t('settings.about.reportDescription')}
          onPress={() => void Linking.openURL(ISSUES_URL)}
          testID="about-report"
        />
        <ListRow
          divider
          icon="github"
          title={t('settings.about.source')}
          description={t('settings.about.sourceDescription')}
          onPress={() => void Linking.openURL(REPOSITORY_URL)}
          testID="about-source"
        />
      </CardGroup>
      <CardGroup title={t('settings.about.title')} padded>
        {SOURCES.map((key) => (
          <Text key={key} variant="bodyMedium">
            {t(`settings.about.${key}`)}
          </Text>
        ))}
      </CardGroup>
    </>
  );
}
