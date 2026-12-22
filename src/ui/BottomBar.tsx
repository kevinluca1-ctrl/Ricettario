import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/theme';

/** Holds the main action of a screen; stays in reach while the content scrolls. */
export function BottomBar({
  children,
  aboveTabs = false,
  testID,
}: {
  children: ReactNode;
  /** On a tab screen the tab bar already keeps clear of the system's bar. */
  aboveTabs?: boolean;
  testID?: string;
}) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: theme.colors.elevation.level1,
          borderTopColor: theme.colors.outlineVariant,
          paddingBottom: (aboveTabs ? 0 : insets.bottom) + 12,
        },
      ]}
      testID={testID}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
});
