// "Usually in your recipes": the typical amount and preparations of a linked
// ingredient (docs/PLAN.md F57). Nothing is filled in until the user taps a chip.
// Display only: it renders inside a Paper Portal, which sits outside DatabaseProvider,
// so the caller reads the usage before the portal (`useIngredientUsage`).
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { listIngredientUsage } from '@/db/repositories/ingredients';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { spacing } from '@/theme';
import { Chip } from '@/ui';

import { summarizeUsage, typicalAmount, type IngredientUsage } from '../ingredientUsage';

const SUGGESTED_ICON = 'auto-fix';

export type SuggestedAmount = { quantity: number; unit: string | null };

/** Usage of a linked ingredient in the user's recipes; null for an unlinked row. */
export function useIngredientUsage(ingredientId: string | null): IngredientUsage | null {
  const lines = useDbQuery(
    useCallback(
      (db) => (ingredientId ? listIngredientUsage(db, ingredientId) : []),
      [ingredientId],
    ),
  );
  return summarizeUsage(lines);
}

type Props = {
  usage: IngredientUsage | null;
  /** Servings of the recipe being edited; no amount is offered without them. */
  servings: number | null;
  /** Offer an amount (only while the row has none). */
  offerAmount: boolean;
  /** Offer preparations (only while the row has none). */
  offerPreparation: boolean;
  onAmount: (amount: SuggestedAmount) => void;
  onPreparation: (text: string) => void;
};

export function IngredientUsageHints({
  usage,
  servings,
  offerAmount,
  offerPreparation,
  onAmount,
  onPreparation,
}: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language, unitLabel } = useRecipeFormat();

  const amount = offerAmount && servings !== null ? typicalAmount(usage, servings) : null;
  const preparations = offerPreparation ? (usage?.preparations ?? []) : [];
  if (!amount && preparations.length === 0) return null;

  const amountText = amount
    ? amount.unit && amount.unit !== 'pc'
      ? `${formatAmount(amount.quantity, amount.unit, language)} ${unitLabel(amount.unit, amount.quantity)}`
      : formatAmount(amount.quantity, amount.unit, language)
    : '';

  return (
    <View style={styles.box} testID="ingredient-usage">
      <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('suggestions.usage.title')}
      </Text>
      <View style={styles.chips}>
        {amount && servings !== null ? (
          <Chip
            compact
            icon={SUGGESTED_ICON}
            onPress={() => onAmount(amount)}
            testID="ingredient-usage-amount"
          >
            {t('suggestions.usage.amount', { amount: amountText, count: servings })}
          </Chip>
        ) : null}
        {preparations.map((text, index) => (
          <Chip
            key={text}
            compact
            onPress={() => onPreparation(text)}
            testID={`ingredient-usage-preparation-${index}`}
          >
            {text}
          </Chip>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.xs },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
