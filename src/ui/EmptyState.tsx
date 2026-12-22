import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';

import { radius, spacing } from '@/theme';

type Props = {
  icon: string;
  title: string;
  body?: string;
  /** Buttons for the obvious next step. */
  children?: ReactNode;
  testID?: string;
};

/** Nothing here yet: says what belongs here and offers the first step. */
export function EmptyState({ icon, title, body, children, testID }: Props) {
  const theme = useTheme();
  return (
    <View style={styles.box} testID={testID}>
      <View style={[styles.circle, { backgroundColor: theme.colors.primaryContainer }]}>
        <Icon source={icon} size={32} color={theme.colors.onPrimaryContainer} />
      </View>
      <Text variant="titleLarge" style={styles.center}>
        {title}
      </Text>
      {body ? (
        <Text
          variant="bodyMedium"
          style={[styles.center, { color: theme.colors.onSurfaceVariant }]}
        >
          {body}
        </Text>
      ) : null}
      {children ? <View style={styles.actions}>{children}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: spacing.sm, padding: spacing.xl },
  circle: {
    width: 72,
    height: 72,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  // Full width: centred text that is only as wide as its measured letters loses its last word
  // on some Android phones, where bold letters are drawn wider than they are measured.
  center: { alignSelf: 'stretch', textAlign: 'center' },
  actions: { alignSelf: 'stretch', gap: spacing.sm, marginTop: spacing.md },
});
