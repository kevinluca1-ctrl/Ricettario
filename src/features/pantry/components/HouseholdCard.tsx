// The section for things that are not food (cleaning products, toilet paper, batteries). It sits
// apart from the food, in its own quiet card, and folds away with one tap.
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { spacing } from '@/theme';
import { Card } from '@/ui';

import { HOUSEHOLD_ICON } from '../foodIcons';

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
  const muted = theme.colors.onSurfaceVariant;
  return (
    <Card quiet testID={testID}>
      <TouchableRipple
        onPress={() => setOpen((value) => !value)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        testID={`${testID}-toggle`}
      >
        <View style={styles.head}>
          <Icon source={HOUSEHOLD_ICON} size={18} color={muted} />
          <Text variant="titleSmall" style={styles.title}>
            {title}
          </Text>
          <Text variant="labelMedium" style={{ color: muted }}>
            {count}
          </Text>
          <Icon source={open ? 'chevron-up' : 'chevron-down'} size={22} color={muted} />
        </View>
      </TouchableRipple>
      {open ? <View testID={`${testID}-body`}>{children}</View> : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    minHeight: 52,
  },
  title: { flex: 1 },
});
