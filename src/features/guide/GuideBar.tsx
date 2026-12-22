import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Icon, IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { radius, spacing } from '@/theme';

import { CHAPTERS, currentStep, nextChapter, onRecipe, type ChapterId } from './chapters';
import { setBase, setFinished, setStep, startChapter, stopGuide, useGuide } from './store';
import { beginChapter, useGuideProgress } from './useGuideProgress';

/** Says what to do now, below every screen, until the chapter is done or closed. */
export function GuideBar() {
  const { chapter } = useGuide();
  return chapter ? <Bar key={chapter} chapter={chapter} /> : null;
}

function Bar({ chapter }: { chapter: ChapterId }) {
  const { t } = useTranslation('guide');
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const guide = useGuide();
  const { counts, done, finish } = useGuideProgress();
  const steps = CHAPTERS[chapter].steps;

  const base = guide.base;
  useEffect(() => {
    if (!base) setBase(counts);
  }, [base, counts]);

  const index = currentStep(chapter, { ...guide.screen, ...counts, base: base ?? counts, path });
  const finished = guide.finished || (base !== null && index === steps.length);
  const step = finished ? null : (steps[index]?.key ?? null);
  useEffect(() => setStep(step), [step]);
  useEffect(() => {
    if (!finished) return;
    if (!guide.finished) setFinished();
    finish(chapter);
  }, [finished, guide.finished, finish, chapter]);

  const next = finished ? nextChapter(chapter, [...done, chapter]) : null;
  const ink = { color: theme.colors.onTertiaryContainer };
  // The first step is where the chapter starts: from anywhere else there is a way back to it.
  const away = !finished && index === 0 && path !== CHAPTERS[chapter].start;
  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: theme.colors.tertiaryContainer,
          paddingBottom: insets.bottom + 12,
        },
      ]}
      accessibilityLiveRegion="polite"
      testID="guide-bar"
    >
      <View style={styles.row}>
        <Icon
          source={finished ? 'check-circle' : CHAPTERS[chapter].icon}
          size={28}
          color={theme.colors.onTertiaryContainer}
        />
        <View style={styles.text}>
          <Text variant="labelMedium" style={ink}>
            {finished
              ? t('finished')
              : t('progress', {
                  title: t(`chapters.${chapter}.title`),
                  step: index + 1,
                  count: steps.length,
                })}
          </Text>
          <Text variant="bodyLarge" style={[ink, styles.now]} testID="guide-now">
            {finished
              ? t(`chapters.${chapter}.done`)
              : // The key is made of the chapter and one of its own steps.
                t(`chapters.${chapter}.steps.${step}` as 'chapters.recipe.steps.plus')}
          </Text>
        </View>
        <IconButton
          icon="close"
          size={22}
          iconColor={theme.colors.onTertiaryContainer}
          style={styles.close}
          accessibilityLabel={t('close')}
          onPress={stopGuide}
          testID="guide-close"
        />
      </View>
      {away ? (
        <Button mode="contained" onPress={() => beginChapter(chapter)} testID="guide-take-me">
          {t('takeMe')}
        </Button>
      ) : null}
      {finished ? (
        <View style={styles.buttons}>
          <Button onPress={stopGuide} testID="guide-enough">
            {t('enough')}
          </Button>
          {next ? (
            <Button
              mode="contained"
              style={styles.next}
              // From the recipe just saved straight on to cooking it.
              onPress={() =>
                (next === 'cook' && onRecipe(path) ? startChapter : beginChapter)(next)
              }
              testID="guide-next"
            >
              {t('next', { title: t(`chapters.${next}.title`) })}
            </Button>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingTop: 12,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
  },
  row: { flexDirection: 'row', gap: 12, alignItems: 'flex-start' },
  text: { flex: 1, gap: 2 },
  now: { fontWeight: '600' },
  close: { margin: -6, width: 48, height: 48 },
  buttons: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  next: { flex: 1 },
});
