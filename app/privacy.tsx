import { ScrollView, StyleSheet } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';
import { CardGroup } from '@/ui';

/** In this order: what stays here first, then every service that is asked, and what it gets. */
const PARTS = [
  'phone',
  'account',
  'ai',
  'speech',
  'lookups',
  'updates',
  'crash',
  'control',
] as const;

/** What stays on the phone, what leaves it and when. Keep in step with docs/PRIVACY.md. */
export default function PrivacyScreen() {
  const { t } = useTranslation();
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
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
});
