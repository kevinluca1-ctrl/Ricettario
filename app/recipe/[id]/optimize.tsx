import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, Divider, HelperText, Switch, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { getRecipe } from '@/db/repositories/recipes';
import { useAccount } from '@/features/account/useAccount';
import { optimizeWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { OptimizedMethod } from '@/features/import/ai/optimize';
import { useLanguage } from '@/i18n/LanguageProvider';
import { buildSteps, isChange, type OriginalStep } from '@/features/optimize/applyOptimization';
import { useModifiedVariant } from '@/features/recipes/useModifiedVariant';
import { spacing } from '@/theme';

/**
 * AI method optimizer (docs/PLAN.md 6.8): shows the original next to the suggestion, step
 * by step. The suggestion already passed the food-safety table; the user accepts steps
 * one by one and the result is saved as a new linked variant. The original stays as it is.
 */
export default function OptimizeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language } = useLanguage();
  const { email } = useAccount();
  const detail = useDbQuery(useCallback((db) => getRecipe(db, id), [id]));
  const { createModified, busy: saving } = useModifiedVariant();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [method, setMethod] = useState<OptimizedMethod | null>(null);
  const [accepted, setAccepted] = useState<boolean[]>([]);
  const [saveFailed, setSaveFailed] = useState(false);
  if (!detail) return null;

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
    setSaveFailed(false);
    try {
      const steps = buildSteps(originals, method, accepted);
      const variantId = await createModified(
        id,
        {
          variantType: 'personal',
          title: t('optimize.variantTitle', { title: detail.recipe.title }),
          variantSummary: t('optimize.variantSummary'),
        },
        (input) => ({
          ...input,
          steps: steps.map(({ keeps, ...step }) => {
            const saved = keeps === null ? undefined : input.steps[keeps];
            return { ...step, id: saved?.id, photos: saved?.photos ?? [] };
          }),
        }),
      );
      router.replace({ pathname: '/recipe/[id]', params: { id: variantId } });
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
      {email === null ? (
        <HelperText type="info" testID="optimize-sign-in">
          {t('import.errors.ai_sign_in')}
        </HelperText>
      ) : null}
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
              <Card key={index} style={styles.card} testID={`optimize-step-${index}`}>
                <Card.Content style={styles.cardBody}>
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
                </Card.Content>
              </Card>
            );
          })}
          {saveFailed ? (
            <HelperText type="error" testID="optimize-save-failed">
              {t('optimize.saveFailed')}
            </HelperText>
          ) : null}
          <Button
            mode="contained"
            icon="source-branch"
            loading={saving}
            disabled={saving}
            onPress={() => void save()}
            testID="optimize-save"
          >
            {t('optimize.save')}
          </Button>
          <Text variant="bodySmall" style={muted}>
            {t('optimize.saveNote')}
          </Text>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  card: { marginBottom: spacing.xs },
  cardBody: { gap: spacing.xs },
  accept: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
