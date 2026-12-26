import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Divider, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { MissingPage } from '@/components/MissingPage';
import { AiHint } from '@/features/import/components/AiHint';
import { useCatalogQuery, useDb, useDbQuery } from '@/db/DatabaseProvider';
import { listIngredients, localizedName } from '@/db/repositories/ingredients';
import { lineNutritionInputs, listDietDefinitions } from '@/db/repositories/nutrition';
import { getRecipe, toRecipeInput } from '@/db/repositories/recipes';
import { useAiAccess } from '@/features/account/useAiAccess';
import { proposeVariantWithAi, type AiError } from '@/features/import/ai/aiClient';
import { buildDietVariant, type DietVariantOutcome } from '@/features/diets/dietVariant';
import { useReasonText } from '@/features/diets/useReasonText';
import { indexIngredients, matchIngredientName } from '@/features/import/mapDraft';
import { formatNumber } from '@/features/recipes/format';
import { useModifiedVariant } from '@/features/recipes/useModifiedVariant';
import { writtenLanguage } from '@/features/recipes/writtenLanguage';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Card, Chip } from '@/ui';

const MACROS = ['kcal', 'proteinG', 'carbsG', 'fatG', 'sugarG'] as const;

/**
 * Diet variant (docs/PLAN.md 6.8). The AI proposes substitutions; the app recomputes the
 * nutrition and the diet rule itself and shows before and after. The result is saved as a
 * new linked variant of kind "dietary"; the original is never changed.
 */
export default function DietVariantScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const db = useDb();
  const { language } = useLanguage();
  const { blocked } = useAiAccess();
  const reasonText = useReasonText();
  const detail = useDbQuery(useCallback((d) => getRecipe(d, id), [id]));
  const rules = useCatalogQuery('dietDefinitions', listDietDefinitions);
  const { createModified, busy: saving } = useModifiedVariant();
  const [dietId, setDietId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [outcome, setOutcome] = useState<DietVariantOutcome | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  if (!detail) return <MissingPage kind="recipe" />;

  const rule = rules.find((item) => item.id === dietId) ?? null;
  const muted = { color: theme.colors.onSurfaceVariant };
  // New lines join the recipe, so they are written in its language.
  const written = writtenLanguage(detail.recipe, language);
  const num = (value: number) => formatNumber(Math.round(value * 10) / 10, language);

  const run = async () => {
    if (!rule) return;
    setBusy(true);
    setError(null);
    setOutcome(null);
    const recipeInput = toRecipeInput(detail);
    const catalog = listIngredients(db);
    const index = indexIngredients(catalog);
    let failure: AiError | null = null;
    const result = await buildDietVariant({
      lines: recipeInput.ingredients,
      servings: detail.recipe.servingsBase,
      rule,
      resolve: (name) => {
        const match = matchIngredientName(index, name, detail.recipe.title, written);
        return match.kind === 'exact' ? match.ingredientId : null;
      },
      inputsOf: (lines) => lineNutritionInputs(db, lines),
      propose: async (feedback) => {
        const answer = await proposeVariantWithAi({
          title: detail.recipe.title,
          servings: detail.recipe.servingsBase,
          ingredients: recipeInput.ingredients.map((line, i) => ({ index: i, text: line.rawText })),
          diet: {
            name: localizedName(rule.names, language),
            excludedFlags: rule.excludedFlags,
            thresholds: rule.thresholds,
          },
          feedback,
          uiLanguage: written,
          reasonLanguage: language,
          catalog: catalog.slice(0, 400).map((item) => localizedName(item.names, written)),
        });
        if (!answer.ok) {
          failure = answer.error;
          return null;
        }
        return answer.data;
      },
    });
    setBusy(false);
    if (!result) {
      setError(failure ?? 'ai_invalid');
      return;
    }
    setOutcome(result);
  };

  const save = async () => {
    if (!outcome || !rule) return;
    setSaveFailed(false);
    try {
      const dietName = localizedName(rule.names, language);
      const variantId = await createModified(
        id,
        {
          variantType: 'dietary',
          title: t('dietVariant.variantTitle', { title: detail.recipe.title, diet: dietName }),
          variantSummary:
            outcome.proposal.summary || t('dietVariant.variantSummary', { diet: dietName }),
        },
        (input) => ({ ...input, ingredients: outcome.lines }),
      );
      router.replace({ pathname: '/recipe/[id]', params: { id: variantId } });
    } catch {
      setSaveFailed(true);
    }
  };

  const status = (value: DietVariantOutcome['after']) => t(`diets.status.${value.result.status}`);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text variant="bodyMedium" style={muted}>
        {t('dietVariant.body')}
      </Text>
      <AiHint blocked={blocked} testID="diet-sign-in" />
      <View style={styles.chips}>
        {rules.map((item) => (
          <Chip
            key={item.id}
            selected={item.id === dietId}
            onPress={() => {
              setDietId(item.id);
              setOutcome(null);
            }}
            testID={`diet-choice-${item.id}`}
          >
            {localizedName(item.names, language)}
          </Chip>
        ))}
      </View>
      <Button
        mode="contained"
        icon="creation-outline"
        loading={busy}
        disabled={busy || !rule || blocked !== null || detail.ingredients.length === 0}
        onPress={() => void run()}
        testID="diet-run"
      >
        {busy ? t('dietVariant.working') : t('dietVariant.run')}
      </Button>
      {error ? (
        <HelperText type="error" testID="diet-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}

      {outcome ? (
        <>
          <Text variant="titleSmall" testID="diet-result">
            {outcome.after.result.status === 'compliant'
              ? t('dietVariant.fits', { diet: rule ? localizedName(rule.names, language) : '' })
              : t('dietVariant.fitsNot')}
          </Text>
          <Text variant="bodySmall" style={muted}>
            {`${t('dietVariant.before')}: ${status(outcome.before)}  |  ${t('dietVariant.after')}: ${status(outcome.after)}`}
          </Text>
          {outcome.after.result.status !== 'compliant'
            ? outcome.after.result.reasons.map((reason, i) => (
                <Text key={i} variant="bodySmall" style={muted} testID="diet-why-not">
                  {reasonText(reason)}
                </Text>
              ))
            : null}
          {outcome.attempts > 1 ? (
            <Text variant="bodySmall" style={muted}>
              {t('dietVariant.retried')}
            </Text>
          ) : null}

          <Card padded>
            <View style={styles.row}>
              <Text variant="labelSmall" style={styles.name}>
                {t('dietVariant.perPortion')}
              </Text>
              <Text variant="labelSmall" style={styles.cell}>
                {t('dietVariant.before')}
              </Text>
              <Text variant="labelSmall" style={styles.cell}>
                {t('dietVariant.after')}
              </Text>
            </View>
            {MACROS.map((key) => (
              <View key={key} style={styles.row} testID={`diet-macro-${key}`}>
                <Text variant="bodyMedium" style={styles.name}>
                  {t(`dietVariant.macros.${key}`)}
                </Text>
                <Text variant="bodyMedium" style={styles.cell}>
                  {num(outcome.before.nutrition[key])}
                </Text>
                <Text variant="bodyMedium" style={styles.cell}>
                  {num(outcome.after.nutrition[key])}
                </Text>
              </View>
            ))}
          </Card>

          <Text variant="titleSmall">{t('dietVariant.changes')}</Text>
          {outcome.proposal.substitutions.length === 0 ? (
            <Text style={muted}>{t('dietVariant.noChanges')}</Text>
          ) : (
            outcome.proposal.substitutions.map((sub) => (
              <View key={sub.index} style={styles.change} testID={`diet-change-${sub.index}`}>
                <Text variant="bodyMedium">
                  {`${detail.ingredients[sub.index]?.rawText ?? ''} → ${
                    sub.action === 'remove'
                      ? t('dietVariant.removed')
                      : `${sub.quantity ?? ''} ${sub.unit ?? ''} ${sub.name ?? ''}`
                          .replace(/\s+/g, ' ')
                          .trim()
                  }`}
                </Text>
                {sub.reason ? (
                  <Text variant="bodySmall" style={muted}>
                    {sub.reason}
                  </Text>
                ) : null}
              </View>
            ))
          )}
          <Divider />
          {saveFailed ? (
            <HelperText type="error" testID="diet-save-failed">
              {t('optimize.saveFailed')}
            </HelperText>
          ) : null}
          <Button
            mode="contained"
            icon="source-branch"
            loading={saving}
            disabled={saving}
            onPress={() => void save()}
            testID="diet-save"
          >
            {t('dietVariant.save')}
          </Button>
          <Text variant="bodySmall" style={muted}>
            {t('dietVariant.note')}
          </Text>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center' },
  name: { flex: 2 },
  cell: { flex: 1, textAlign: 'right' },
  change: { gap: 2 },
});
