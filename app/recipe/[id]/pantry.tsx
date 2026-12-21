import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, List, Snackbar, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbQuery } from '@/db/DatabaseProvider';
import {
  addToShopping,
  applyDeduction,
  ingredientFacts,
  listInventory,
  recipeNeedLines,
  toStockItem,
  undoDeduction,
  type InventoryRow,
} from '@/db/repositories/pantry';
import { priceStatsByIngredient } from '@/db/repositories/prices';
import { getRecipe } from '@/db/repositories/recipes';
import { estimateCost, formatMoney, type PriceMode } from '@/features/prices/prices';
import {
  checkNeeds,
  mergeNeeds,
  planDeduction,
  toBuy,
  type NeedCheck,
  type NeedStatus,
} from '@/features/pantry/stock';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { spacing } from '@/theme';

const PRICE_MODES: readonly PriceMode[] = ['latest', 'average', 'lowest'];

const ICON: Record<NeedStatus, string> = {
  have: 'check-circle-outline',
  partial: 'circle-half-full',
  missing: 'close-circle-outline',
  check: 'help-circle-outline',
  unmatched: 'help-circle-outline',
};

/**
 * "Do I have everything?" (Phase 6): the recipe's lines against what is at home, with the
 * missing ones one tap from the shopping list, and "cooked it" taking the amounts out of
 * the stock (with undo).
 */
export default function RecipePantryScreen() {
  const { id, servings } = useLocalSearchParams<{ id: string; servings?: string }>();
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const db = useDb();
  const { language, unitLabel } = useRecipeFormat();
  const detail = useDbQuery(useCallback((d) => getRecipe(d, id), [id]));
  const stock = useDbQuery(listInventory);
  const [priceMode, setPriceMode] = useState<PriceMode>('latest');
  const priceStats = useDbQuery(priceStatsByIngredient);
  const [message, setMessage] = useState<{ text: string; undo?: InventoryRow[] } | null>(null);

  const wanted = Number(servings);
  const base = detail?.recipe.servingsBase ?? 1;
  const factor = Number.isFinite(wanted) && wanted > 0 && base > 0 ? wanted / base : 1;
  const facts = useMemo(() => ingredientFacts(db), [db]);
  const factsOf = useCallback((key: string) => facts.get(key) ?? {}, [facts]);
  const needs = useMemo(
    () => (detail ? mergeNeeds(recipeNeedLines(db, id, factor), factsOf) : []),
    [db, id, factor, factsOf, detail],
  );
  const stockItems = useMemo(() => stock.map(toStockItem), [stock]);
  const checks = useMemo(
    () => checkNeeds(needs, stockItems, factsOf),
    [needs, stockItems, factsOf],
  );
  const servingsNow = Math.round(base * factor * 100) / 100;
  const cost = useMemo(
    () =>
      estimateCost(needs, (key) => priceStats.get(key) ?? null, factsOf, servingsNow, priceMode),
    [needs, priceStats, factsOf, servingsNow, priceMode],
  );
  if (!detail) return null;

  const buy = toBuy(checks);
  const amountText = (quantity: number | null, unit: string | null) =>
    quantity === null
      ? ''
      : `${formatAmount(quantity, unit, language)}${unit ? ` ${unitLabel(unit, quantity)}` : ''}`;
  const statusText = (check: NeedCheck) =>
    check.status === 'partial'
      ? t('check.status.partial', { amount: amountText(check.missing, check.need.unit) })
      : t(`check.status.${check.status}`);

  const addMissing = () => {
    addToShopping(db, buy);
    setMessage({ text: t('check.added') });
  };
  const cooked = () => {
    const changes = planDeduction(needs, stockItems, factsOf);
    if (changes.length === 0) {
      setMessage({ text: t('check.nothingTaken') });
      return;
    }
    setMessage({ text: t('check.taken'), undo: applyDeduction(db, changes) });
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <Stack.Screen options={{ title: t('check.title') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="titleMedium">{detail.recipe.title}</Text>
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {t('check.forServings', { count: Math.round(base * factor * 100) / 100 })}
        </Text>
        {checks.length === 0 ? (
          <Text style={styles.gap}>{t('check.noIngredients')}</Text>
        ) : (
          <Text variant="bodyMedium" style={styles.gap} testID="pantry-summary">
            {buy.length === 0 ? t('check.allHave') : t('check.toBuy', { count: buy.length })}
          </Text>
        )}
        {checks.map((check) => (
          <List.Item
            key={`${check.need.key}-${check.need.unit}`}
            title={check.need.name}
            description={[
              amountText(check.need.quantity, check.need.unit),
              statusText(check),
              check.instead ? t('check.instead', { name: check.instead.name }) : null,
              check.need.optional ? t('check.optional') : null,
            ]
              .filter(Boolean)
              .join(' · ')}
            left={(props) => <List.Icon {...props} icon={ICON[check.status]} />}
            testID={`need-${check.need.key}`}
          />
        ))}
        <View style={styles.cost} testID="cost-card">
          <Text variant="titleSmall">{t('cost.title')}</Text>
          {cost.lines.some((line) => line.cost !== null) ? (
            <>
              <Text variant="titleMedium" testID="cost-total">
                {t('cost.total', { total: formatMoney(cost.total, language) })}
                {cost.perPortion !== null
                  ? ` · ${t('cost.perPortion', { value: formatMoney(cost.perPortion, language) })}`
                  : ''}
              </Text>
              <View style={styles.chips}>
                {PRICE_MODES.map((mode) => (
                  <Chip
                    key={mode}
                    selected={priceMode === mode}
                    showSelectedOverlay
                    onPress={() => setPriceMode(mode)}
                    testID={`cost-mode-${mode}`}
                  >
                    {t(`cost.mode.${mode}`)}
                  </Chip>
                ))}
              </View>
              {cost.missing.some((line) => line.reason === 'noPrice') ? (
                <Text
                  variant="bodySmall"
                  style={{ color: theme.colors.onSurfaceVariant }}
                  testID="cost-missing"
                >
                  {t('cost.missing', {
                    names: cost.missing
                      .filter((line) => line.reason === 'noPrice')
                      .map((line) => line.need.name)
                      .join(', '),
                  })}
                </Text>
              ) : null}
              {cost.missing.some((line) => line.reason === 'unitMismatch') ? (
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {t('cost.mismatch', {
                    names: cost.missing
                      .filter((line) => line.reason === 'unitMismatch')
                      .map((line) => line.need.name)
                      .join(', '),
                  })}
                </Text>
              ) : null}
            </>
          ) : (
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {t('cost.none')}
            </Text>
          )}
        </View>
        <View style={styles.actions}>
          <Button
            mode="contained"
            icon="cart-plus"
            disabled={buy.length === 0}
            onPress={addMissing}
            testID="pantry-add-missing"
          >
            {t('check.addMissing')}
          </Button>
          <Button mode="outlined" icon="pot-steam-outline" onPress={cooked} testID="pantry-cooked">
            {t('check.cooked')}
          </Button>
        </View>
      </ScrollView>
      <Snackbar
        visible={message !== null}
        onDismiss={() => setMessage(null)}
        duration={6000}
        action={
          message?.undo
            ? {
                label: t('check.undo'),
                onPress: () => {
                  if (message.undo) undoDeduction(db, message.undo);
                },
              }
            : undefined
        }
      >
        {message?.text ?? ''}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.xs, paddingBottom: spacing.xl },
  gap: { marginTop: spacing.sm },
  actions: { marginTop: spacing.lg, gap: spacing.sm },
  cost: { marginTop: spacing.lg, gap: spacing.xs },
  chips: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
