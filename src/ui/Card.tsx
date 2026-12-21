import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from 'react-native-paper';

import { radius, spacing } from '@/theme';

type Props = {
  children: ReactNode;
  /** Quiet cards sit one step back (household items, things left out). */
  quiet?: boolean;
  /** Free content (text, fields, buttons) gets the padding that rows bring themselves. */
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** The one card of the app: rounded, one tone above the page, no shadow. */
export function Card({ children, quiet = false, padded = false, style, testID }: Props) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: quiet ? theme.colors.surfaceVariant : theme.colors.elevation.level1,
          borderColor: theme.colors.outlineVariant,
        },
        !theme.dark && !quiet && styles.border,
        padded && styles.padded,
        style,
      ]}
      testID={testID}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.md, overflow: 'hidden' },
  padded: { padding: spacing.md, gap: spacing.sm },
  // White on a light page needs an edge; in the dark the tone is enough.
  border: { borderWidth: StyleSheet.hairlineWidth },
});
