import { Stack } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, spacing } from '@/theme';

type Props = {
  /** Begins the testIDs: "tour" gives `tour-next`. */
  name: string;
  /** Said in the bar: "Step 2 of 12". */
  progress: string;
  /** The way out, before the last page. */
  skip: string;
  pages: readonly { key: string; title: string }[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
  /** The page itself. */
  children: ReactNode;
};

/** One thing after the other, with a way back and a way out on every page. */
export function Pager({ name, progress, skip, pages, index, onIndex, onClose, children }: Props) {
  const { t } = useTranslation('welcome');
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const last = index === pages.length - 1;

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + spacing.md }]}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: progress,
          headerRight: () =>
            last ? null : (
              <Button onPress={onClose} testID={`${name}-skip-all`}>
                {skip}
              </Button>
            ),
        }}
      />
      <View style={styles.bars}>
        {pages.map((page, i) => (
          <Pressable
            key={page.key}
            style={styles.barTouch}
            onPress={() => onIndex(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: i === index }}
            accessibilityLabel={page.title}
            testID={`${name}-go-${page.key}`}
          >
            <View
              style={[
                styles.bar,
                {
                  backgroundColor: i <= index ? theme.colors.primary : theme.colors.surfaceVariant,
                },
              ]}
            />
          </Pressable>
        ))}
      </View>

      <ScrollView key={pages[index]?.key} contentContainerStyle={styles.content}>
        <Animated.View entering={FadeIn.duration(250)} style={styles.card}>
          {children}
        </Animated.View>
      </ScrollView>

      <View style={styles.buttons}>
        {index > 0 ? (
          <Button onPress={() => onIndex(index - 1)} testID={`${name}-back`}>
            {t('tour.back')}
          </Button>
        ) : null}
        <Button
          mode="contained"
          style={styles.flex}
          contentStyle={styles.next}
          onPress={() => (last ? onClose() : onIndex(index + 1))}
          testID={`${name}-next`}
        >
          {last ? t('tour.done') : t('tour.next')}
        </Button>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  bars: { flexDirection: 'row', paddingHorizontal: spacing.md, gap: spacing.xs },
  // A thin bar with a tall touch area.
  barTouch: { flex: 1, height: 44, justifyContent: 'center' },
  bar: { height: 4, borderRadius: radius.full },
  content: { padding: spacing.md, paddingTop: spacing.xs },
  card: { gap: spacing.md },
  flex: { flex: 1 },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  next: { minHeight: 48 },
});
