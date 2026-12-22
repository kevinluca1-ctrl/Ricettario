import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

import type { SuggestionSource } from '../merge';

const SUGGESTED_ICON = 'auto-fix';

type Props = {
  /** Set while the field holds an unconfirmed suggestion. */
  source: SuggestionSource | undefined;
  testID?: string;
  children: ReactNode;
};

/**
 * Tints a form field that holds a suggestion and says where it comes from. There is no button
 * here: editing the field makes it the user's own, and the suggestion panel keeps or removes a
 * whole area.
 */
export function SuggestedField({ source, testID, children }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  if (!source) return <>{children}</>;
  const color = theme.colors.onSecondaryContainer;
  return (
    <View
      style={[styles.box, { backgroundColor: theme.colors.secondaryContainer }]}
      testID={testID}
    >
      {children}
      <View style={styles.row} testID={testID ? `${testID}-note` : undefined}>
        <Icon source={SUGGESTED_ICON} size={14} color={color} />
        <Text variant="labelSmall" style={[styles.text, { color }]}>
          {t(`suggestions.source.${source}`)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.md, padding: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
    paddingVertical: 2,
  },
  text: { flex: 1 },
});
