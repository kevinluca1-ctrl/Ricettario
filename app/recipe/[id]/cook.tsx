import { useKeepAwake } from 'expo-keep-awake';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Vibration, View } from 'react-native';
import {
  Button,
  Dialog,
  IconButton,
  Portal,
  ProgressBar,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import {
  formatClock,
  idleTimer,
  pauseTimer,
  remainingMs,
  resetTimer,
  startTimer,
  tickTimer,
  type TimerState,
} from '@/features/cooking/timer';
import { MissingPage } from '@/components/MissingPage';
import { StepPhotos } from '@/features/cooking/StepPhotos';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useGuideFact } from '@/features/guide/store';
import { HelpButton } from '@/features/help/HelpButton';
import { IngredientList } from '@/features/recipes/components/IngredientList';
import { ServingSize } from '@/features/recipes/components/ServingSize';
import { StepText } from '@/features/recipes/components/StepText';
import { formatNumber } from '@/features/recipes/format';
import { useMentions } from '@/features/recipes/useMentions';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { RecipeTitle } from '@/features/titles/RecipeTitle';
import { useViewTitles } from '@/features/titles/useTitles';
import { useRecipeView } from '@/features/translation/useRecipeView';
import { spacing } from '@/theme';
import { BottomBar, Card, Chip } from '@/ui';

/** Vibration when a timer is done: three long pulses. */
const DONE_PATTERN = [0, 600, 300, 600, 300, 600];

const NO_LINES: never[] = [];

export default function CookingModeScreen() {
  const {
    id,
    servings: servingsParam,
    lang,
  } = useLocalSearchParams<{ id: string; servings?: string; lang?: string }>();
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language, formatMinutes } = useRecipeFormat();
  // Leaving at once, before the screen lock is off, is fine.
  useKeepAwake(undefined, { suppressDeactivateWarnings: true });

  const view = useRecipeView(id, lang);
  const { shown: detail, language: readIn } = view;
  const titles = useViewTitles(view);
  const mentions = useMentions(detail?.ingredients ?? NO_LINES, readIn);
  const [index, setIndex] = useState(0);
  useGuideFact('cookStep', index);
  const stepCount = detail?.steps.length ?? 0;
  useGuideFact('cookEnd', stepCount > 0 && index >= stepCount - 1);
  const [showIngredients, setShowIngredients] = useState(false);
  // Timers keep running when moving between steps.
  const [timers, setTimers] = useState<Record<string, TimerState>>({});
  const [now, setNow] = useState(() => Date.now());

  const anyRunning = Object.values(timers).some((timer) => timer.status === 'running');
  // Latest timers for the interval callback, without restarting the interval.
  const timersRef = useRef(timers);
  useEffect(() => {
    timersRef.current = timers;
  }, [timers]);

  useEffect(() => {
    if (!anyRunning) return;
    const interval = setInterval(() => {
      const tickAt = Date.now();
      setNow(tickAt);
      // Finish timers whose time is up and vibrate once for them.
      const finished = Object.entries(timersRef.current).filter(
        ([, timer]) => timer.status === 'running' && tickTimer(timer, tickAt).status === 'done',
      );
      if (finished.length === 0) return;
      // Mark them done right away so the next tick does not vibrate again
      // before React has re-rendered.
      const updated = { ...timersRef.current };
      for (const [stepId, timer] of finished) updated[stepId] = tickTimer(timer, tickAt);
      timersRef.current = updated;
      Vibration.vibrate(DONE_PATTERN);
      setTimers((current) => {
        const next = { ...current };
        for (const [stepId] of finished) {
          const timer = next[stepId];
          if (timer) next[stepId] = tickTimer(timer, tickAt);
        }
        return next;
      });
    }, 250);
    return () => clearInterval(interval);
  }, [anyRunning]);

  const steps = detail?.steps ?? [];
  if (!detail) return <MissingPage kind="recipe" />;
  if (steps.length === 0) {
    return (
      <View style={styles.center}>
        <Text variant="bodyLarge">{t('detail.noSteps')}</Text>
      </View>
    );
  }

  const step = steps[Math.min(index, steps.length - 1)]!;
  const base = detail.recipe.servingsBase;
  const servings = Number(servingsParam) > 0 ? Number(servingsParam) : base;
  const timer = timers[step.id] ?? (step.durationSec ? idleTimer(step.durationSec) : null);
  const setTimer = (next: TimerState) => setTimers((current) => ({ ...current, [step.id]: next }));
  const runningElsewhere = Object.entries(timers).filter(
    ([stepId, other]) => stepId !== step.id && other.status === 'running',
  ).length;
  const isLast = index >= steps.length - 1;

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <Stack.Screen
        options={{
          title: titles.title,
          headerTitle: () => <RecipeTitle titles={titles} variant="titleMedium" />,
          headerRight: () => (
            <View style={styles.actions}>
              <HelpButton topic="cooking" />
              <IconButton
                icon="format-list-bulleted"
                accessibilityLabel={t('cooking.ingredients')}
                onPress={() => setShowIngredients(true)}
                testID="cook-ingredients"
              />
            </View>
          ),
        }}
      />
      {/* A fixed height: in the browser the bar would otherwise fill the page. */}
      <View style={styles.progress}>
        <ProgressBar progress={(index + 1) / steps.length} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
          {t('cooking.stepOf', { current: index + 1, total: steps.length })}
        </Text>
        <StepText mentions={mentions} size="cook" testID="cook-step-text">
          {step.text}
        </StepText>
        <StepPhotos key={step.id} photos={step.photos} />
        {step.temperatureC !== null ? (
          <Chip icon="thermometer" style={styles.chip}>
            {t('detail.temperature', { value: formatNumber(step.temperatureC, language) })}
          </Chip>
        ) : null}

        {timer ? (
          <Card quiet style={styles.timer}>
            <Text
              style={[styles.clock, timer.status === 'done' && { color: theme.colors.primary }]}
              testID="cook-timer"
            >
              {timer.status === 'done'
                ? t('cooking.timer.done')
                : formatClock(remainingMs(timer, now))}
            </Text>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {formatMinutes((step.durationSec ?? 0) / 60)}
            </Text>
            <View style={styles.timerButtons}>
              {timer.status === 'running' ? (
                <Button
                  mode="contained-tonal"
                  icon="pause"
                  onPress={() => setTimer(pauseTimer(timer, Date.now()))}
                >
                  {t('cooking.timer.pause')}
                </Button>
              ) : timer.status !== 'done' ? (
                <Button
                  mode="contained"
                  icon="play"
                  onPress={() => {
                    const startedAt = Date.now();
                    setNow(startedAt);
                    setTimer(startTimer(timer, startedAt));
                  }}
                  testID="cook-timer-start"
                >
                  {timer.status === 'paused' ? t('cooking.timer.resume') : t('cooking.timer.start')}
                </Button>
              ) : null}
              {timer.status !== 'idle' ? (
                <Button icon="restore" onPress={() => setTimer(resetTimer(timer))}>
                  {t('cooking.timer.reset')}
                </Button>
              ) : null}
            </View>
          </Card>
        ) : null}

        {runningElsewhere > 0 ? (
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('cooking.otherTimers', { count: runningElsewhere })}
          </Text>
        ) : null}
      </ScrollView>

      <BottomBar>
        <Button
          mode="outlined"
          icon="chevron-left"
          disabled={index === 0}
          onPress={() => setIndex((i) => Math.max(0, i - 1))}
          style={styles.navButton}
          contentStyle={styles.navContent}
          testID="cook-previous"
        >
          {t('cooking.previous')}
        </Button>
        <GuideTarget at="cook.next" shape="pill" style={styles.navButton}>
          <Button
            mode="contained"
            icon={isLast ? 'check' : 'chevron-right'}
            onPress={() => (isLast ? router.back() : setIndex((i) => i + 1))}
            contentStyle={[styles.navContent, !isLast && styles.iconRight]}
            testID="cook-next"
          >
            {isLast ? t('cooking.finish') : t('cooking.next')}
          </Button>
        </GuideTarget>
      </BottomBar>

      <Portal>
        <Dialog
          visible={showIngredients}
          onDismiss={() => setShowIngredients(false)}
          style={styles.dialog}
        >
          <Dialog.Title>
            {t('detail.servings', { count: servings, value: formatNumber(servings, language) })}
          </Dialog.Title>
          <Dialog.ScrollArea>
            <ScrollView contentContainerStyle={styles.dialogContent}>
              <ServingSize size={detail.recipe.servingSize} />
              <IngredientList
                ingredients={detail.ingredients}
                baseServings={base}
                servings={servings}
                language={readIn ?? undefined}
              />
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setShowIngredients(false)}>{t('diets.close')}</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row' },
  progress: { height: 4 },
  screen: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  content: { padding: spacing.lg, gap: spacing.lg },
  chip: { alignSelf: 'flex-start' },
  timer: { padding: spacing.md, alignItems: 'center', gap: spacing.xs },
  clock: { fontSize: 56, lineHeight: 64, fontVariant: ['tabular-nums'] },
  timerButtons: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  navButton: { flex: 1 },
  navContent: { minHeight: 52 },
  iconRight: { flexDirection: 'row-reverse' },
  dialog: { maxHeight: '85%' },
  dialogContent: { paddingVertical: spacing.sm },
});
