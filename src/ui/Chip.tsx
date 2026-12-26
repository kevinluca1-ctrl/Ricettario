import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';

import { addedColors, radius, spacing } from '@/theme';

type Props = {
  children: ReactNode;
  icon?: string;
  /** Chosen: filled in the accent colour with a check. Not chosen: only an outline. */
  selected?: boolean;
  /** Part of what is being edited (a tag of the recipe): green, usually with `onClose`. */
  added?: boolean;
  /** Opens a menu or sheet: shows a small arrow at the end. */
  opensMenu?: boolean;
  /** Smaller, for facts inside a text (time, temperature). */
  compact?: boolean;
  disabled?: boolean;
  onPress?: () => void;
  /** Shows a cross at the end that removes or clears it. */
  onClose?: () => void;
  closeIconAccessibilityLabel?: string;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/** Filter, choice or small fact. A chosen chip never looks like one that is not. */
export function Chip({
  children,
  icon,
  selected = false,
  added = false,
  opensMenu = false,
  compact = false,
  disabled = false,
  onPress,
  onClose,
  closeIconAccessibilityLabel,
  accessibilityLabel,
  style,
  testID,
}: Props) {
  const theme = useTheme();
  const pressable = onPress !== undefined;
  const green = addedColors(theme);
  const filled = selected ? theme.colors.onPrimaryContainer : added ? green.onContainer : null;
  const color = filled ?? theme.colors.onSurface;
  const iconColor = filled ?? theme.colors.onSurfaceVariant;
  const look: ViewStyle = selected
    ? { backgroundColor: theme.colors.primaryContainer, borderColor: theme.colors.primaryContainer }
    : added
      ? { backgroundColor: green.container, borderColor: green.line }
      : pressable || onClose
        ? { backgroundColor: 'transparent', borderColor: theme.colors.outlineVariant }
        : {
            backgroundColor: theme.colors.surfaceVariant,
            borderColor: theme.colors.surfaceVariant,
          };
  const shownIcon = (selected && !onClose) || (added && !icon) ? 'check' : icon;
  const box = [styles.chip, compact && styles.compact, look, disabled && styles.disabled, style];
  const content = (
    <>
      {shownIcon ? <Icon source={shownIcon} size={compact ? 14 : 18} color={iconColor} /> : null}
      <Text
        variant={compact ? 'labelMedium' : 'labelLarge'}
        style={[styles.label, { color }]}
        numberOfLines={1}
      >
        {children}
      </Text>
      {opensMenu && !onClose ? <Icon source="chevron-down" size={18} color={iconColor} /> : null}
      {onClose ? (
        <Pressable
          onPress={onClose}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={closeIconAccessibilityLabel}
          testID={testID ? `${testID}-close` : undefined}
        >
          <Icon source="close" size={compact ? 14 : 18} color={iconColor} />
        </Pressable>
      ) : null}
    </>
  );
  if (!pressable) {
    return (
      <View style={box} testID={testID} accessibilityLabel={accessibilityLabel}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      // 36 or 28 px high, 48 px to touch.
      hitSlop={compact ? { top: 10, bottom: 10 } : { top: 6, bottom: 6 }}
      android_ripple={{ color: theme.colors.outlineVariant, foreground: true }}
      accessibilityRole="button"
      accessibilityState={{ selected: selected || added, disabled }}
      accessibilityLabel={accessibilityLabel}
      style={box}
      testID={testID}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    minHeight: 36,
    paddingHorizontal: spacing.md - 2,
    borderRadius: radius.full,
    borderWidth: 1,
    overflow: 'hidden',
  },
  compact: { minHeight: 28, paddingHorizontal: 10, gap: spacing.xs },
  disabled: { opacity: 0.4 },
  label: { flexShrink: 1 },
});
