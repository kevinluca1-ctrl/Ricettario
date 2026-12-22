import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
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

/** A small heading with one card below it: the building block of settings and overview lists. */
export function CardGroup({ title, children, padded = false, testID }: Props) {
  const theme = useTheme();
  return (
    <View style={styles.group} testID={testID}>
      <Text
        variant="titleSmall"
        accessibilityRole="header"
        style={[styles.title, { color: theme.colors.primary }]}
      >
        {title}
      </Text>
      <Card padded={padded}>{children}</Card>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.sm },
  title: { paddingHorizontal: spacing.xs },
});
