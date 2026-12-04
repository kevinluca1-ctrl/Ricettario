import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

import type { SuggestionSource } from '../merge';

const SUGGESTED_ICON = 'auto-fix';

type Props = {
  /** Set while the field holds an unconfirmed suggestion. */
  source: SuggestionSource | undefined;
  onKeep: () => void;
  testID?: string;
  children: ReactNode;
};

/** Tints a form field that holds a suggestion and says where it comes from. */
export function SuggestedField({ source, onKeep, testID, children }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  if (!source) return <>{children}</>;
  return (
    <View
      style={[styles.box, { backgroundColor: theme.colors.secondaryContainer }]}
      testID={testID}
    >
      {children}
      <View style={styles.row}>
        <Icon source={SUGGESTED_ICON} size={16} color={theme.colors.onSecondaryContainer} />
        <Text
          variant="bodySmall"
          style={[styles.text, { color: theme.colors.onSecondaryContainer }]}
        >
          {t('suggestions.suggestedFrom', { source: t(`suggestions.source.${source}`) })}
        </Text>
        <Button compact mode="text" onPress={onKeep} testID={testID ? `${testID}-keep` : undefined}>
          {t('suggestions.keep')}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, padding: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingLeft: spacing.xs },
  text: { flex: 1 },
});
