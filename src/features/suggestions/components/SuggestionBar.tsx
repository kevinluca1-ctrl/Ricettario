import { StyleSheet, View } from 'react-native';
import { Button, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

type Props = { count: number; onKeepAll: () => void; onRemoveAll: () => void };

/** Shown while the form holds suggestions: keep them all or remove them all. */
export function SuggestionBar({ count, onKeepAll, onRemoveAll }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  if (count === 0) return null;
  return (
    <Surface
      elevation={0}
      style={[styles.bar, { backgroundColor: theme.colors.secondaryContainer }]}
      testID="suggestion-bar"
    >
      <Text variant="bodyMedium" style={{ color: theme.colors.onSecondaryContainer }}>
        {t('suggestions.count', { count })}
      </Text>
      <View style={styles.actions}>
        <Button compact onPress={onRemoveAll} testID="suggestions-remove">
          {t('suggestions.removeAll')}
        </Button>
        <Button compact mode="contained-tonal" onPress={onKeepAll} testID="suggestions-keep-all">
          {t('suggestions.acceptAll')}
        </Button>
      </View>
    </Surface>
  );
}

const styles = StyleSheet.create({
  bar: { borderRadius: radius.md, padding: spacing.sm, gap: spacing.xs },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
