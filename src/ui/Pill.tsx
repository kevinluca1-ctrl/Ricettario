import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { radius, spacing } from '@/theme';

type Props = {
  label: string;
  /** Small glyph before the label, drawn in the pill's text colour by the caller. */
  icon?: ReactNode;
  /** "filled" for a fact (diet, tag); "outline" for an action such as "+3 more". */
  variant?: 'filled' | 'outline';
  onPress?: () => void;
  testID?: string;
};

/** Small rounded label for tags, diets and similar short facts. */
export function Pill({ label, icon, variant = 'filled', onPress, testID }: Props) {
  const theme = useTheme();
  const outline = variant === 'outline';
  const textColor = outline ? theme.colors.onSurfaceVariant : theme.colors.onSecondaryContainer;
  const style = [
    styles.pill,
    outline
      ? [styles.outline, { borderColor: theme.colors.outline }]
      : { backgroundColor: theme.colors.secondaryContainer },
  ];
  const content = (
    <>
      {icon}
      <Text style={[styles.text, { color: textColor }]}>{label}</Text>
    </>
  );
  if (onPress) {
    return (
      <Pressable onPress={onPress} style={style} accessibilityRole="button" testID={testID}>
        {content}
      </Pressable>
    );
  }
  return (
    <View style={style} testID={testID}>
      {content}
    </View>
  );
}

/** The colour a pill's icon should use. */
export function usePillIconColor(variant: 'filled' | 'outline' = 'filled'): string {
  const theme = useTheme();
  return variant === 'outline' ? theme.colors.onSurfaceVariant : theme.colors.onSecondaryContainer;
}

/** Gap between pills in a row. */
export const PILL_GAP = 6;
export const PILL_ICON_SIZE = 14;
const PILL_PADDING_HORIZONTAL = 10;

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: PILL_PADDING_HORIZONTAL,
    paddingVertical: spacing.xs,
    borderRadius: radius.lg,
  },
  outline: { borderWidth: StyleSheet.hairlineWidth, backgroundColor: 'transparent' },
  // Plain text style: Android clips the last letter and descenders of text with
  // letter spacing inside small containers ("Quic", "Budget" cut at the bottom).
  text: { fontSize: 13, lineHeight: 18, letterSpacing: 0, fontWeight: '500' },
});
