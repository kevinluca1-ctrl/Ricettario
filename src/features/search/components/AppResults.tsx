// "In the app": settings, actions and library entries that match the search text.
import { StyleSheet, View } from 'react-native';
import { List, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

import type { AppResult } from '../appSearch';

type Props = { results: readonly AppResult[]; onPick: (result: AppResult) => void };

export function AppResults({ results, onPick }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  if (results.length === 0) return null;
  return (
    <View style={styles.wrap} testID="app-results">
      <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('search.app.title')}
      </Text>
      <Surface style={styles.card} elevation={1}>
        {results.map((result) => (
          <List.Item
            key={result.id}
            title={result.label}
            description={t(`search.app.kind.${result.kind}`)}
            left={(props) => <List.Icon {...props} icon={result.icon} />}
            onPress={() => onPick(result)}
            testID={`app-result-${result.id}`}
          />
        ))}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, paddingHorizontal: spacing.sm, paddingBottom: spacing.sm },
  card: { borderRadius: radius.md, overflow: 'hidden' },
});
