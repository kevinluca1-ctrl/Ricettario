// "In the app": settings, actions and library entries that match the search text.
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';
import { Card, ListRow } from '@/ui';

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
      <Card>
        {results.map((result, index) => (
          <ListRow
            key={result.id}
            divider={index > 0}
            icon={result.icon}
            title={result.label}
            description={t(`search.app.kind.${result.kind}`)}
            onPress={() => onPick(result)}
            testID={`app-result-${result.id}`}
          />
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs, paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
});
