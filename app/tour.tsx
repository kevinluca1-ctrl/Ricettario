import { router } from 'expo-router';
import { useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { Pager } from '@/features/welcome/Pager';
import { WELCOME_PHOTOS } from '@/features/welcome/photos';
import { TOUR_STEPS } from '@/features/welcome/tour';
import { radius, spacing } from '@/theme';

const POINTS = ['a', 'b', 'c'] as const;

/** One card per feature. Every step can be skipped, so can the rest; Settings opens it again. */
export default function TourScreen() {
  const { t } = useTranslation('welcome');
  const theme = useTheme();
  const [index, setIndex] = useState(0);
  const step = TOUR_STEPS[index] ?? TOUR_STEPS[0];
  const muted = { color: theme.colors.onSurfaceVariant };

  return (
    <Pager
      name="tour"
      progress={t('tour.progress', { step: index + 1, count: TOUR_STEPS.length })}
      skip={t('tour.skipAll')}
      pages={TOUR_STEPS.map(({ key }) => ({ key, title: t(`tour.steps.${key}.title`) }))}
      index={index}
      onIndex={setIndex}
      onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))}
    >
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
    </Pager>
  );
}

const styles = StyleSheet.create({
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
});
