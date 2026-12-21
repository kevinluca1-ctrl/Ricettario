import { StyleSheet, View } from 'react-native';
import { Icon, Switch, Text, TouchableRipple, useTheme } from 'react-native-paper';

import { spacing } from '@/theme';

type Props = {
  title: string;
  description?: string;
  icon?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  /** Draws a line above; off for the first row of a card. */
  divider?: boolean;
  /** Belongs to the switch itself. */
  testID?: string;
};

/** A setting that is on or off; the whole row can be tapped. */
export function SwitchRow({
  title,
  description,
  icon,
  value,
  onChange,
  divider = false,
  testID,
}: Props) {
  const theme = useTheme();
  const muted = theme.colors.onSurfaceVariant;
  return (
    <TouchableRipple
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={title}
      accessibilityHint={description}
      style={divider ? [styles.divider, { borderTopColor: theme.colors.outlineVariant }] : null}
    >
      <View style={styles.row}>
        {icon ? <Icon source={icon} size={22} color={muted} /> : null}
        <View style={styles.text}>
          <Text variant="bodyLarge" style={styles.title}>
            {title}
          </Text>
          {description ? (
            <Text variant="bodySmall" style={{ color: muted }}>
              {description}
            </Text>
          ) : null}
        </View>
        <Switch value={value} onValueChange={onChange} testID={testID} />
      </View>
    </TouchableRipple>
  );
}

const styles = StyleSheet.create({
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 56,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  text: { flex: 1, gap: 2 },
  title: { fontWeight: '500' },
});
