// The last prices of one food as thin columns from zero, oldest on the left. One series, so one
// colour and no legend; the newest column is the strong one. Only the highest and the newest
// price are written out, the full list stands below the chart.
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import { spacing } from '@/theme';

import { displayUnitPrice, type TrendPoint } from '../prices';

const HEIGHT = 72;

type Props = {
  points: readonly TrendPoint[];
  /** Read out instead of the columns. */
  label: string;
  format: (value: number) => string;
  formatDate: (time: number) => string;
  testID?: string;
};

export function PriceTrend({ points, label, format, formatDate, testID }: Props) {
  const theme = useTheme();
  const muted = { color: theme.colors.onSurfaceVariant };
  const values = points.map((point) => displayUnitPrice(point.price).value);
  const top = Math.max(...values);
  const first = points[0];
  const last = points[points.length - 1];
  if (points.length < 2 || !(top > 0) || !first || !last) return null;
  const highest = values.lastIndexOf(top);
  const marked = new Set([highest, values.length - 1]);
  return (
    <View style={styles.box} accessible accessibilityLabel={label} testID={testID}>
      <View style={[styles.plot, { borderBottomColor: theme.colors.outlineVariant }]}>
        {points.map((point, index) => (
          <View key={point.id} style={styles.slot}>
            {marked.has(index) ? (
              <Text variant="labelSmall" style={muted} numberOfLines={1}>
                {format(values[index] ?? 0)}
              </Text>
            ) : null}
            <View
              style={[
                styles.column,
                {
                  height: Math.max(2, ((values[index] ?? 0) / top) * HEIGHT),
                  backgroundColor: theme.colors.primary,
                  opacity: index === points.length - 1 ? 1 : 0.45,
                },
              ]}
            />
          </View>
        ))}
      </View>
      <View style={styles.axis}>
        <Text variant="labelSmall" style={muted}>
          {formatDate(first.recordedAt)}
        </Text>
        <Text variant="labelSmall" style={muted}>
          {formatDate(last.recordedAt)}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm, gap: 4 },
  plot: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    minHeight: HEIGHT + 18,
    borderBottomWidth: 1,
  },
  slot: { flex: 1, alignItems: 'center', gap: 2 },
  column: { width: '60%', maxWidth: 24, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  axis: { flexDirection: 'row', justifyContent: 'space-between' },
});
