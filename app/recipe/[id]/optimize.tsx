import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Divider, HelperText, Switch, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { MissingPage } from '@/components/MissingPage';
import { SignInHint } from '@/features/import/components/SignInHint';
import { useDbQuery } from '@/db/DatabaseProvider';
import { getRecipe } from '@/db/repositories/recipes';
import { useAccount } from '@/features/account/useAccount';
import { optimizeWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { OptimizedMethod } from '@/features/import/ai/optimize';
import { useLanguage } from '@/i18n/LanguageProvider';
import { buildSteps, isChange, type OriginalStep } from '@/features/optimize/applyOptimization';
import type { RecipeInput } from '@/features/recipes/schema';
import { useModifiedVariant } from '@/features/recipes/useModifiedVariant';
import { useReplaceRecipe } from '@/features/recipes/useReplaceRecipe';
import { spacing } from '@/theme';
import { Card, ConfirmDialog, ListRow } from '@/ui';

/** Where the accepted steps go. The first one is chosen at the start: it changes nothing. */
const SAVE_AS = ['variant', 'keepOld', 'replace'] as const;
type SaveAs = (typeof SAVE_AS)[number];
const ON = 'radiobox-marked';
const OFF = 'radiobox-blank';

/**
 * AI method optimizer (docs/PLAN.md 6.4): shows the original next to the suggestion, step
 * by step. The suggestion already passed the food-safety table; the user accepts steps
 * one by one, then chooses where they go: into a new linked variant, or into this recipe, with
 * or without keeping the old method as a variant (ADR-0030).
 */
export default function OptimizeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language } = useLanguage();
  const { email } = useAccount();
  const detail = useDbQuery(useCallback((db) => getRecipe(db, id), [id]));
  const { createModified, busy: creating } = useModifiedVariant();
  const { replace, busy: replacing } = useReplaceRecipe();
  const saving = creating || replacing;
  const [saveAs, setSaveAs] = useState<SaveAs>('variant');
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [method, setMethod] = useState<OptimizedMethod | null>(null);
  const [accepted, setAccepted] = useState<boolean[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);
  if (!detail) return <MissingPage kind="recipe" />;

  const originals: OriginalStep[] = detail.steps.map((step) => ({
    id: step.id,
    text: step.text,
    temperatureC: step.temperatureC,
    durationSec: step.durationSec,
    timer: step.timer,
  }));
  const muted = { color: theme.colors.onSurfaceVariant };

  const suggest = async () => {
    setBusy(true);
    setError(null);
    const result = await optimizeWithAi({
      title: detail.recipe.title,
      ingredients: detail.ingredients.map((row) => row.rawText),
      steps: originals.map((step) => ({
        text: step.text,
        temperatureC: step.temperatureC,
        durationMin: step.durationSec === null ? null : Math.round(step.durationSec / 60),
      })),
      uiLanguage: language,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setMethod(result.data);
    setAccepted(
      result.data.steps.map((step) => isChange(step, originals[step.from ?? -1] ?? undefined)),
    );
  };

  const save = async () => {
    if (!method) return;
    setAsking(false);
    setSaveFailed(false);
    const steps = buildSteps(originals, method, accepted);
    const withMethod = (input: RecipeInput): RecipeInput => ({
      ...input,
      steps: steps.map(({ keeps, ...step }) => {
        const saved = keeps === null ? undefined : input.steps[keeps];
        return { ...step, id: saved?.id, photos: saved?.photos ?? [] };
      }),
    });
    const { title } = detail.recipe;
    try {
      if (saveAs === 'variant') {
        const variantId = await createModified(
          id,
          {
            variantType: 'personal',
            title: t('optimize.variantTitle', { title }),
            variantSummary: t('optimize.variantSummary'),
          },
          withMethod,
        );
        router.replace({ pathname: '/recipe/[id]', params: { id: variantId } });
        return;
      }
      await replace(
        id,
        withMethod,
        saveAs === 'keepOld'
          ? {
              variantType: 'personal',
              title: t('optimize.oldTitle', { title }),
              variantSummary: t('optimize.oldSummary'),
            }
          : undefined,
      );
      if (router.canGoBack()) router.back();
      else router.replace({ pathname: '/recipe/[id]', params: { id } });
    } catch {
      setSaveFailed(true);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('optimize.title') }} />
      <Text variant="bodyMedium" style={muted}>
        {t('optimize.body')}
      </Text>
      {email === null ? <SignInHint testID="optimize-sign-in" /> : null}
      {detail.steps.length === 0 ? (
        <Text testID="optimize-no-steps">{t('optimize.noSteps')}</Text>
      ) : (
        <Button
          mode="contained"
          icon="creation-outline"
          loading={busy}
          disabled={busy || email === null}
          onPress={() => void suggest()}
          testID="optimize-run"
        >
          {busy ? t('optimize.working') : t('optimize.run')}
        </Button>
      )}
      {error ? (
        <HelperText type="error" testID="optimize-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}

      {method ? (
        <>
          <Text variant="titleSmall" testID="optimize-result">
            {method.summary || t('optimize.resultTitle')}
          </Text>
          <HelperText type="info">{t('optimize.safetyNote')}</HelperText>
          {method.steps.map((step, index) => {
            const original = step.from === null ? undefined : originals[step.from];
            const changed = isChange(step, original);
            return (
              <Card padded key={index} testID={`optimize-step-${index}`}>
                {changed && original ? (
                  <>
                    <Text variant="labelSmall" style={muted}>
                      {t('optimize.original')}
                    </Text>
                    <Text variant="bodyMedium" style={muted}>
                      {original.text}
                    </Text>
                    <Divider />
                  </>
                ) : null}
                <Text variant="labelSmall" style={muted}>
                  {changed ? t('optimize.suggested') : t('optimize.unchanged')}
                </Text>
                <Text variant="bodyMedium">{step.text}</Text>
                <Text variant="bodySmall" style={muted}>
                  {[
                    step.temperatureC !== null ? `${step.temperatureC} °C` : null,
                    step.durationMin !== null
                      ? t('optimize.minutes', { count: step.durationMin })
                      : null,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </Text>
                {step.reason ? (
                  <Text variant="bodySmall" style={muted}>
                    {step.reason}
                  </Text>
                ) : null}
                {changed ? (
                  <View style={styles.accept}>
                    <Text variant="bodyMedium">{t('optimize.accept')}</Text>
                    <Switch
                      value={accepted[index] === true}
                      onValueChange={(on) =>
                        setAccepted(accepted.map((value, i) => (i === index ? on : value)))
                      }
                      testID={`optimize-accept-${index}`}
                    />
                  </View>
                ) : null}
              </Card>
            );
          })}
          <Text variant="titleLarge" accessibilityRole="header">
            {t('optimize.saveAs')}
          </Text>
          <Card>
            {SAVE_AS.map((option, index) => (
              <ListRow
                key={option}
                plain
                divider={index > 0}
                selected={saveAs === option}
                icon={saveAs === option ? ON : OFF}
                title={t(`optimize.saveOptions.${option}.title`)}
                description={t(`optimize.saveOptions.${option}.body`)}
                disabled={saving}
                onPress={() => setSaveAs(option)}
                testID={`optimize-as-${option}`}
              />
            ))}
          </Card>
          {saveFailed ? (
            <HelperText type="error" testID="optimize-save-failed">
              {t('optimize.saveFailed')}
            </HelperText>
          ) : null}
          <Text variant="bodySmall" style={muted}>
            {t('optimize.saveNote')}
          </Text>
          <Button
            mode="contained"
            icon="content-save-outline"
            loading={saving}
            disabled={saving}
            onPress={() => (saveAs === 'replace' ? setAsking(true) : void save())}
            testID="optimize-save"
          >
            {t('optimize.save')}
          </Button>
          <ConfirmDialog
            visible={asking}
            title={t('optimize.replaceTitle')}
            body={t('optimize.replaceBody', { title: detail.recipe.title })}
            cancelLabel={t('variant.cancel')}
            confirmLabel={t('optimize.replaceConfirm')}
            destructive
            onCancel={() => setAsking(false)}
            onConfirm={() => void save()}
            confirmTestID="optimize-replace-confirm"
          />
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  accept: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
