import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ISSUES_URL } from '@/lib/project';
import { spacing } from '@/theme';
import { EmptyState } from '@/ui';

type Props = {
  title: string;
  body: string;
  /** The technical message, for a report. */
  message: string;
  onRetry?: () => void;
  onHome?: () => void;
};

/** Something broke: says that the data is safe, offers a way on, and shows what to report. */
export function ErrorScreen({ title, body, message, onRetry, onHome }: Props) {
  const { t } = useTranslation();
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ backgroundColor: theme.colors.background }}
      contentContainerStyle={[
        styles.page,
        { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl },
      ]}
      testID="error-screen"
    >
      <EmptyState icon="alert-circle-outline" title={title} body={body}>
        {onRetry ? (
          <Button mode="contained" icon="refresh" onPress={onRetry} testID="error-retry">
            {t('error.retry')}
          </Button>
        ) : null}
        {onHome ? (
          <Button mode="outlined" onPress={onHome} testID="error-home">
            {t('error.home')}
          </Button>
        ) : null}
        <Button
          icon="open-in-new"
          onPress={() => void Linking.openURL(ISSUES_URL)}
          testID="error-report"
        >
          {t('error.report')}
        </Button>
      </EmptyState>
      <View style={styles.details}>
        <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {t('error.details')}
        </Text>
        <Text variant="bodySmall" selectable style={{ color: theme.colors.onSurfaceVariant }}>
          {message}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center' },
  details: { paddingHorizontal: spacing.xl, gap: spacing.xs },
});
