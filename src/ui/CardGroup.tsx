import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { spacing } from '@/theme';

import { Card } from './Card';

type Props = {
  title: string;
  children: ReactNode;
  /** Free content (text, fields, buttons) gets the padding rows bring themselves. */
  padded?: boolean;
  testID?: string;
};

/** The small coloured heading above a group of rows, in cards and in long pickers. */
export function GroupTitle({
  children,
  style,
}: {
  children: string;
  style?: StyleProp<TextStyle>;
}) {
  const theme = useTheme();
  return (
    <Text
      variant="titleSmall"
      accessibilityRole="header"
      style={[{ color: theme.colors.primary }, style]}
    >
      {children}
    </Text>
  );
}

/** A small heading with one card below it: the building block of settings and overview lists. */
export function CardGroup({ title, children, padded = false, testID }: Props) {
  return (
    <View style={styles.group} testID={testID}>
      <GroupTitle style={styles.title}>{title}</GroupTitle>
      <Card padded={padded}>{children}</Card>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  title: { paddingHorizontal: spacing.xs },
});
