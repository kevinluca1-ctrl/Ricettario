import { router, Stack } from 'expo-router';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { WELCOME_PHOTOS } from '@/features/welcome/photos';
import { TOUR_STEPS } from '@/features/welcome/tour';
import { radius, spacing } from '@/theme';

const LAST = TOUR_STEPS.length - 1;
const POINTS = ['a', 'b', 'c'] as const;

/** One card per feature. Every step can be skipped, so can the rest; Settings opens it again. */
export default function TourScreen() {
  const { t } = useTranslation('welcome');
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const [index, setIndex] = useState(0);
  const step = TOUR_STEPS[index] ?? TOUR_STEPS[0];
  const last = index === LAST;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  const muted = { color: theme.colors.onSurfaceVariant };
  const progress = t('tour.progress', { step: index + 1, count: TOUR_STEPS.length });

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + spacing.md }]}>
      <Stack.Screen
        options={{
          title: progress,
          headerRight: () =>
            last ? null : (
              <Button onPress={close} testID="tour-skip-all">
                {t('tour.skipAll')}
              </Button>
            ),
        }}
      />
      <View style={styles.bars}>
        {TOUR_STEPS.map((one, i) => (
          <Pressable
            key={one.key}
            style={styles.barTouch}
            onPress={() => setIndex(i)}
            accessibilityRole="button"
            accessibilityState={{ selected: i === index }}
            accessibilityLabel={t(`tour.steps.${one.key}.title`)}
            testID={`tour-go-${one.key}`}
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

      <ScrollView key={step.key} contentContainerStyle={styles.content}>
        <Animated.View entering={FadeIn.duration(250)} style={styles.card}>
          <View>
            <Image
              source={WELCOME_PHOTOS[step.photo]}
              style={styles.photo}
              accessibilityElementsHidden
              importantForAccessibility="no"
            />
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: theme.colors.primaryContainer,
                  borderColor: theme.colors.background,
                },
              ]}
            >
              <Icon source={step.icon} size={30} color={theme.colors.onPrimaryContainer} />
            </View>
          </View>
          <Text
            variant="headlineSmall"
            style={styles.title}
            accessibilityRole="header"
            testID="tour-title"
          >
            {t(`tour.steps.${step.key}.title`)}
          </Text>
          <Text variant="bodyLarge" style={muted}>
            {t(`tour.steps.${step.key}.body`)}
          </Text>
          {POINTS.map((point, i) => (
            <View key={point} style={styles.point}>
              <Icon source={step.points[i]} size={24} color={theme.colors.primary} />
              <Text variant="bodyMedium" style={styles.flex}>
                {t(`tour.steps.${step.key}.${point}`)}
              </Text>
            </View>
          ))}
          {'open' in step ? (
            <Button
              mode="outlined"
              icon="arrow-top-right"
              onPress={() => router.push(step.open)}
              style={styles.show}
              testID="tour-show"
            >
              {t('tour.show')}
            </Button>
          ) : null}
        </Animated.View>
      </ScrollView>

      <View style={styles.buttons}>
        {index > 0 ? (
          <Button onPress={() => setIndex(index - 1)} testID="tour-back">
            {t('tour.back')}
          </Button>
        ) : null}
        <Button
          mode="contained"
          style={styles.flex}
          contentStyle={styles.next}
          onPress={() => (last ? close() : setIndex(index + 1))}
          testID="tour-next"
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
  barTouch: { flex: 1, height: 32, justifyContent: 'center' },
  bar: { height: 4, borderRadius: radius.full },
  content: { padding: spacing.md, paddingTop: spacing.xs },
  card: { gap: spacing.md },
  photo: { width: '100%', height: 200, borderRadius: radius.lg },
  badge: {
    position: 'absolute',
    left: spacing.md,
    bottom: -20,
    width: 64,
    height: 64,
    borderRadius: radius.full,
    borderWidth: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // Room for the badge that hangs below the photo.
  title: { marginTop: spacing.md },
  point: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  flex: { flex: 1 },
  show: { alignSelf: 'flex-start' },
  buttons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  next: { minHeight: 48 },
});
