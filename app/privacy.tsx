import { ScrollView, StyleSheet } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { LegalRow } from '@/features/settings/LegalRow';
import { legalUrl } from '@/lib/project';
import { spacing } from '@/theme';
import { Card, CardGroup } from '@/ui';

/** In this order: what stays here first, then every service that is asked, and what it gets. */
const PARTS = [
  'phone',
  'account',
  'ai',
  'speech',
  'feedback',
  'lookups',
  'updates',
  'crash',
  'control',
  'rights',
] as const;

/** What stays on the phone, what leaves it and when. Keep in step with docs/PRIVACY.md. */
export default function PrivacyScreen() {
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text variant="bodyLarge">{t('privacy.intro')}</Text>
      {PARTS.map((part) => (
        <CardGroup key={part} title={t(`privacy.${part}.title`)} padded>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurface }}>
            {t(`privacy.${part}.body`)}
          </Text>
        </CardGroup>
      ))}
      {legalUrl(i18n.language) ? (
        <Card>
          <LegalRow />
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
});
