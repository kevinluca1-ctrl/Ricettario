import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { spacing } from '@/theme';

import { Overline } from './Overline';
import type { RowProps } from './useSelection';

const MARKED = 'checkbox-marked-circle';
const UNMARKED = 'checkbox-blank-circle-outline';
const CHOICE = {
  one: { on: 'radiobox-marked', off: 'radiobox-blank' },
  many: { on: 'checkbox-marked', off: 'checkbox-blank-outline' },
} as const;

type Props = {
  title: string;
  /** Small capitals above the title: the other name of a recipe. */
  overline?: string | null;
  description?: string;
  icon?: string;
  /** In place of the icon: a picture or a number. */
  start?: ReactNode;
  /** Value or control at the end (a switch, an amount). */
  end?: ReactNode;
  /** Current choice shown at the end in quiet text, before the arrow. */
  value?: string;
  onPress?: () => void;
  /** Selecting several rows (useSelection): press and hold, and its spoken twin. */
  onLongPress?: () => void;
  accessibilityActions?: RowProps['accessibilityActions'];
  onAccessibilityAction?: RowProps['onAccessibilityAction'];
  /** While selecting: a box in place of the icon shows whether this row is selected. */
  marked?: boolean;
  /** Hides the arrow of a pressable row (when the row toggles something itself). */
  plain?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  /** The row opens and closes what is below it. */
  expanded?: boolean;
  /** One of several choices: read out as chosen or not. */
  selected?: boolean;
  /** A choice with its box or circle in place of the icon: one of several, or any number. */
  choice?: 'one' | 'many';
  /** Inside a dialog or a padded card, which bring their own margin at the sides. */
  flush?: boolean;
  /** Draws a line above; off for the first row of a card. */
  divider?: boolean;
  testID?: string;
};

/** One line of a card: icon, title, explanation, and what is at the end. */
export function ListRow({
  title,
  overline,
  description,
  icon,
  start,
  end,
  value,
  onPress,
  onLongPress,
  accessibilityActions,
  onAccessibilityAction,
  marked,
  plain = false,
  destructive = false,
  disabled = false,
  expanded,
  selected,
  choice,
  flush = false,
  divider = false,
  testID,
}: Props) {
  const theme = useTheme();
  const muted = theme.colors.onSurfaceVariant;
  const shownIcon =
    marked !== undefined
      ? marked
        ? MARKED
        : UNMARKED
      : choice
        ? CHOICE[choice][selected ? 'on' : 'off']
        : icon;
  const role =
    marked !== undefined || choice === 'many'
      ? 'checkbox'
      : selected === undefined
        ? 'button'
        : 'radio';
  const row = (
    <View style={[styles.row, flush && styles.flush]}>
      {start}
      {shownIcon ? (
        <Icon
          source={shownIcon}
          size={22}
          color={
            destructive
              ? theme.colors.error
              : marked || (choice && selected)
                ? theme.colors.primary
                : muted
          }
        />
      ) : null}
      <View style={styles.text}>
        {overline ? <Overline>{overline}</Overline> : null}
        <Text
          variant="bodyLarge"
          style={destructive ? { color: theme.colors.error } : styles.rowTitle}
        >
          {title}
        </Text>
        {description ? (
          <Text variant="bodySmall" style={{ color: muted }}>
            {description}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="bodyMedium" style={[styles.value, { color: muted }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {end}
      {expanded !== undefined ? (
        <Icon source={expanded ? 'chevron-up' : 'chevron-down'} size={22} color={muted} />
      ) : null}
      {onPress && !plain && !choice && expanded === undefined ? (
        <Icon source="chevron-right" size={22} color={muted} />
      ) : null}
    </View>
  );
  return (
    <View
      style={[
        divider && { borderTopWidth: StyleSheet.hairlineWidth },
        { borderTopColor: theme.colors.outlineVariant },
        disabled && styles.disabled,
        marked && { backgroundColor: theme.colors.secondaryContainer },
      ]}
    >
      {onPress ? (
        <TouchableRipple
          onPress={onPress}
          onLongPress={onLongPress}
          accessibilityActions={accessibilityActions}
          onAccessibilityAction={onAccessibilityAction}
          disabled={disabled}
          accessibilityRole={role}
          accessibilityState={
            marked !== undefined
              ? { checked: marked }
              : selected === undefined
                ? { disabled, expanded }
                : { checked: selected }
          }
          testID={testID}
        >
          {row}
        </TouchableRipple>
      ) : (
        <View testID={testID}>{row}</View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  flush: { minHeight: 48, paddingHorizontal: 0, paddingVertical: spacing.sm },
  rowTitle: { fontWeight: '500' },
  text: { flex: 1, gap: 2 },
  value: { flexShrink: 1, maxWidth: '45%' },
  disabled: { opacity: 0.4 },
});
