import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';

import { radius, spacing } from '@/theme';

type Option<T extends string> = { value: T; label: string; icon?: string; testID?: string };

type Props<T extends string> = {
  value: T;
  options: readonly Option<T>[];
  onChange: (value: T) => void;
};

/** Switch between two to four views or units; the chosen one stands out from the track. */
export function Segmented<T extends string>({ value, options, onChange }: Props<T>) {
  const theme = useTheme();
  return (
    <View
      style={[styles.track, { backgroundColor: theme.colors.surfaceVariant }]}
      accessibilityRole="tablist"
    >
      {options.map((option) => {
        const selected = option.value === value;
        const color = selected ? theme.colors.onPrimaryContainer : theme.colors.onSurfaceVariant;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.option, selected && { backgroundColor: theme.colors.primaryContainer }]}
            testID={option.testID}
          >
            {option.icon ? <Icon source={option.icon} size={18} color={color} /> : null}
            <Text variant="labelLarge" style={[styles.label, { color }]} numberOfLines={1}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: radius.full, padding: spacing.xs },
  option: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
  },
  label: { flexShrink: 1 },
});
