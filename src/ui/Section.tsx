import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { spacing } from '@/theme';

type Props = {
  title: string;
  /** Shown at the end of the title row, e.g. a button. */
  action?: ReactNode;
  /** Left out when what follows needs the full width of the screen. */
  children?: ReactNode;
  testID?: string;
};

/** A titled block of a detail screen (ingredients, steps, notes). */
export function Section({ title, action, children, testID }: Props) {
  return (
    <View style={styles.section} testID={testID}>
      {action ? (
        <View style={styles.header}>
          <Text variant="titleLarge" style={styles.title}>
            {title}
          </Text>
          {action}
        </View>
      ) : (
        <Text variant="titleLarge">{title}</Text>
      )}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { paddingHorizontal: spacing.md, paddingTop: spacing.lg, gap: 12 },
  header: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1 },
});
