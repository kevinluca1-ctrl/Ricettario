import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Card, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { getRecipe } from '@/db/repositories/recipes';
import { useAccount } from '@/features/account/useAccount';
import { illustrateWithAi, type AiError } from '@/features/import/ai/aiClient';
import { CALL_COST } from '@/features/import/ai/quota';
import type { Illustration } from '@/features/import/ai/illustrate';
import { saveIllustration } from '@/features/photos/illustrations';
import { spacing } from '@/theme';

/**
 * AI step drawings (docs/adr/0011): one simple picture per step. Every picture is a draft
 * that is shown here and saved only on "Keep", as a step photo labelled "Drawn by AI".
 */
export default function IllustrateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { email } = useAccount();
  const mutate = useDbMutation();
  const detail = useDbQuery(useCallback((db) => getRecipe(db, id), [id]));
  const [drafts, setDrafts] = useState<Record<string, Illustration>>({});
  const [kept, setKept] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<AiError | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  if (!detail) return null;

  const muted = { color: theme.colors.onSurfaceVariant };
  const steps = detail.steps;

  /** Draws one step; false when the call failed (the reason is shown). */
  const draw = async (stepId: string, text: string): Promise<boolean> => {
    setBusy(stepId);
    setError(null);
    const result = await illustrateWithAi({ title: detail.recipe.title, step: text });
    setBusy(null);
    if (!result.ok) {
      setError(result.error);
      return false;
    }
    setDrafts((current) => ({ ...current, [stepId]: result.data }));
    setKept((current) => ({ ...current, [stepId]: false }));
    return true;
  };

  const drawAll = async () => {
    for (const step of steps) {
      if (drafts[step.id] || kept[step.id]) continue;
      if (!(await draw(step.id, step.text))) return;
    }
  };

  const keep = async (stepId: string) => {
    const draft = drafts[stepId];
    if (!draft) return;
    setSaveFailed(false);
    try {
      await saveIllustration(mutate, stepId, draft);
      setDrafts(({ [stepId]: _gone, ...rest }) => rest);
      setKept((current) => ({ ...current, [stepId]: true }));
    } catch {
      setSaveFailed(true);
    }
  };

  const discard = (stepId: string) => setDrafts(({ [stepId]: _gone, ...rest }) => rest);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('illustrate.title') }} />
      <Text variant="bodyMedium" style={muted}>
        {t('illustrate.body')}
      </Text>
      <HelperText type="info">
        {t('illustrate.costNote', { cost: CALL_COST.illustrate })}
      </HelperText>
      {email === null ? (
        <HelperText type="info" testID="illustrate-sign-in">
          {t('import.errors.ai_sign_in')}
        </HelperText>
      ) : null}
      {steps.length === 0 ? (
        <Text testID="illustrate-no-steps">{t('illustrate.noSteps')}</Text>
      ) : (
        <Button
          mode="contained"
          icon="palette-outline"
          loading={busy !== null}
          disabled={busy !== null || email === null}
          onPress={() => void drawAll()}
          testID="illustrate-all"
        >
          {busy !== null
            ? t('illustrate.working')
            : t('illustrate.drawAll', { count: steps.length })}
        </Button>
      )}
      {error ? (
        <HelperText type="error" testID="illustrate-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}
      {saveFailed ? (
        <HelperText type="error" testID="illustrate-save-failed">
          {t('illustrate.saveFailed')}
        </HelperText>
      ) : null}

      {steps.map((step, index) => {
        const draft = drafts[step.id];
        return (
          <Card key={step.id} style={styles.card} testID={`illustrate-step-${index}`}>
            <Card.Content style={styles.cardBody}>
              <Text variant="labelLarge">{t('illustrate.step', { number: index + 1 })}</Text>
              <Text variant="bodyMedium" numberOfLines={3}>
                {step.text}
              </Text>
              {draft ? (
                <>
                  <Image
                    source={{ uri: `data:image/jpeg;base64,${draft.image.data}` }}
                    style={styles.image}
                    accessibilityLabel={t('illustrate.label')}
                    testID={`illustrate-image-${index}`}
                  />
                  <Text variant="labelSmall" style={muted}>
                    {t('illustrate.label')}
                  </Text>
                  <View style={styles.row}>
                    <Button
                      mode="contained"
                      onPress={() => void keep(step.id)}
                      testID={`illustrate-keep-${index}`}
                    >
                      {t('illustrate.keep')}
                    </Button>
                    <Button onPress={() => discard(step.id)} testID={`illustrate-discard-${index}`}>
                      {t('illustrate.discard')}
                    </Button>
                  </View>
                </>
              ) : kept[step.id] ? (
                <Text variant="labelMedium" style={muted} testID={`illustrate-kept-${index}`}>
                  {t('illustrate.kept')}
                </Text>
              ) : (
                <Button
                  mode="outlined"
                  loading={busy === step.id}
                  disabled={busy !== null || email === null}
                  onPress={() => void draw(step.id, step.text)}
                  testID={`illustrate-draw-${index}`}
                >
                  {t('illustrate.draw')}
                </Button>
              )}
            </Card.Content>
          </Card>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm },
  card: { marginTop: spacing.xs },
  cardBody: { gap: spacing.sm },
  image: { width: '100%', aspectRatio: 1, borderRadius: 8 },
  row: { flexDirection: 'row', gap: spacing.sm },
});
