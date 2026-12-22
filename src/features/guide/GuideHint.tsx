import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';

import { radius, spacing } from '@/theme';

import type { ChapterId, StepKey } from './chapters';
import { useIsStep } from './store';

type Props<C extends ChapterId> = { chapter: C; step: StepKey<C>; children: string };

/** What to do in a dialog or sheet, which covers the bar of the guide. Only while guided. */
export function GuideHint<C extends ChapterId>({ chapter, step, children }: Props<C>) {
  const theme = useTheme();
  const active = useIsStep(chapter, step);
  if (!active) return null;
  return (
    <View
      style={[styles.hint, { backgroundColor: theme.colors.tertiaryContainer }]}
      testID="guide-hint"
    >
      <Icon source="school-outline" size={22} color={theme.colors.onTertiaryContainer} />
      <Text variant="bodyMedium" style={[styles.text, { color: theme.colors.onTertiaryContainer }]}>
        {children}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { flexDirection: 'row', gap: 12, padding: 12, borderRadius: radius.md, margin: spacing.xs },
  text: { flex: 1 },
});
