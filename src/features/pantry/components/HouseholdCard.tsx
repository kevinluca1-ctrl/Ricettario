// The section for things that are not food (cleaning products, toilet paper, batteries). It sits
// apart from the food, in its own tinted card, and folds away with one tap.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Avatar, Surface, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { spacing } from '@/theme';

type Props = {
  title: string;
  count: number;
  testID: string;
  children: ReactNode;
  defaultOpen?: boolean;
};

export function HouseholdCard({ title, count, testID, children, defaultOpen = true }: Props) {
  const theme = useTheme();
  const [open, setOpen] = useState(defaultOpen);
  return (
    <View style={styles.wrap} testID={testID}>
      <Surface
        style={[styles.card, { backgroundColor: theme.colors.surfaceVariant }]}
        elevation={0}
      >
        <TouchableRipple
          onPress={() => setOpen((value) => !value)}
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          testID={`${testID}-toggle`}
        >
          <View style={styles.head}>
            <Avatar.Icon
              size={28}
              icon="spray-bottle"
              style={styles.icon}
              color={theme.colors.onSurfaceVariant}
            />
            <Text variant="titleSmall" style={styles.title}>
              {title}
            </Text>
            <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {count}
            </Text>
            <Avatar.Icon
              size={28}
              icon={open ? 'chevron-up' : 'chevron-down'}
              style={styles.icon}
              color={theme.colors.onSurfaceVariant}
            />
          </View>
        </TouchableRipple>
        {open ? <View testID={`${testID}-body`}>{children}</View> : null}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: spacing.lg },
  card: { marginHorizontal: spacing.md, borderRadius: 16, overflow: 'hidden' },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    minHeight: 56,
  },
  icon: { backgroundColor: 'transparent' },
  title: { flex: 1 },
});
