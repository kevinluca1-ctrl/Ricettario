import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Icon, Snackbar, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { MissingPage } from '@/components/MissingPage';
import { useCatalogQuery, useDb, useDbQuery } from '@/db/DatabaseProvider';
import {
  addToShopping,
  applyDeduction,
  ingredientFacts,
  listStock,
  recipeNeedLines,
  swapRules,
  toStockItem,
  undoDeduction,
  type InventoryRow,
} from '@/db/repositories/pantry';
import { listIngredients, localizedName } from '@/db/repositories/ingredients';
import { swapsAtHome } from '@/features/pantry/substitutes';
import { priceStatsByIngredient } from '@/db/repositories/prices';
import { getRecipe, titlesOf } from '@/db/repositories/recipes';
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
import { RecipeTitle } from '@/features/titles/RecipeTitle';
import { useTitleChoice } from '@/features/titles/useTitles';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { usePlaces } from '@/features/pantry/usePlaces';
import { BottomBar, CardGroup, Chip } from '@/ui';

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
  const choice = useTitleChoice();
  const titles = useDbQuery(useCallback((d) => titlesOf(d, [id], choice).get(id), [id, choice]));
  const stock = useDbQuery(listStock);
  const places = usePlaces();
  const foods = useCatalogQuery('ingredients', listIngredients);
  const { language: uiLanguage } = useLanguage();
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
  const swaps = useMemo(() => {
    const rules = swapRules(db, id);
    const atHome = new Set(stockItems.flatMap((item) => item.ingredientId ?? []));
    return new Map(
      checks
        .filter((check) => check.status === 'missing' && check.need.ingredientId && !check.instead)
        .map((check) => [
          check.need.key,
          swapsAtHome(check.need.ingredientId ?? '', atHome, rules).slice(0, 3),
        ]),
    );
  }, [db, id, checks, stockItems]);
  const servingsNow = Math.round(base * factor * 100) / 100;
  const cost = useMemo(
    () =>
      estimateCost(needs, (key) => priceStats.get(key) ?? null, factsOf, servingsNow, priceMode),
    [needs, priceStats, factsOf, servingsNow, priceMode],
  );
  if (!detail) return <MissingPage kind="recipe" />;

  const buy = toBuy(checks);
  const amountText = (quantity: number | null, unit: string | null) =>
    quantity === null
      ? ''
      : `${formatAmount(quantity, unit, language)}${unit ? ` ${unitLabel(unit, quantity)}` : ''}`;
  const statusText = (check: NeedCheck) =>
    check.status === 'partial'
      ? t('check.status.partial', { amount: amountText(check.missing, check.need.unit) })
      : t(`check.status.${check.status}`);

  const foodName = (foodId: string) => {
    const food = foods.find((item) => item.id === foodId);
    return food ? localizedName(food.names, uiLanguage) : foodId;
  };
  const swapText = (check: NeedCheck) => {
    const found = swaps.get(check.need.key) ?? [];
    if (found.length === 0) return null;
    return t('check.swap', {
      names: found
        .map((swap) =>
          swap.sameAmount
            ? foodName(swap.ingredientId)
            : t('check.swapAmount', { name: foodName(swap.ingredientId) }),
        )
        .join(', '),
    });
  };
  const color: Record<NeedStatus, string> = {
    have: theme.colors.secondary,
    partial: theme.colors.tertiary,
    missing: theme.colors.error,
    check: theme.colors.onSurfaceVariant,
    unmatched: theme.colors.onSurfaceVariant,
  };
  const row = (check: NeedCheck, index: number) => {
    const note = [
      statusText(check),
      check.instead ? t('check.instead', { name: check.instead.name }) : swapText(check),
      check.need.optional ? t('check.optional') : null,
    ]
      .filter(Boolean)
      .join(' · ');
    return (
      <View
        key={`${check.need.key}-${check.need.unit}`}
        style={[
          styles.row,
          index > 0 && styles.divider,
          { borderTopColor: theme.colors.outlineVariant },
        ]}
        testID={`need-${check.need.key}`}
      >
        <Icon source={ICON[check.status]} size={22} color={color[check.status]} />
        <View style={styles.text}>
          <Text variant="bodyLarge">{check.need.name}</Text>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {note}
          </Text>
        </View>
        <Text variant="labelLarge">{amountText(check.need.quantity, check.need.unit)}</Text>
      </View>
    );
  };
  const open = checks.filter((check) => check.status !== 'have');
  const have = checks.filter((check) => check.status === 'have');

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
        <View>
          <RecipeTitle titles={titles ?? { title: detail.recipe.title, otherTitle: null }} />
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('check.forServings', { count: servingsNow })}
          </Text>
        </View>
        {checks.length === 0 ? (
          <Text>{t('check.noIngredients')}</Text>
        ) : (
          <Text variant="titleMedium" testID="pantry-summary">
            {buy.length === 0 ? t('check.allHave') : t('check.toBuy', { count: buy.length })}
          </Text>
        )}
        {places.several ? (
          <Text
            variant="bodySmall"
            style={{ color: theme.colors.onSurfaceVariant }}
            testID="check-home"
          >
            {t('check.home', {
              name: places.home ? places.homeName(places.home) : t('homes.all'),
            })}
          </Text>
        ) : null}
        {open.length > 0 ? (
          <CardGroup title={t('check.missingTitle')}>{open.map(row)}</CardGroup>
        ) : null}
        {have.length > 0 ? (
          <CardGroup title={t('check.haveTitle')}>{have.map(row)}</CardGroup>
        ) : null}
        <CardGroup title={t('cost.title')} padded testID="cost-card">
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
        </CardGroup>
      </ScrollView>
      <BottomBar>
        <Button
          mode="outlined"
          icon="pot-steam-outline"
          onPress={cooked}
          style={styles.action}
          contentStyle={styles.actionContent}
          testID="pantry-cooked"
        >
          {t('check.cooked')}
        </Button>
        <Button
          mode="contained"
          icon="cart-plus"
          disabled={buy.length === 0}
          onPress={addMissing}
          style={styles.action}
          contentStyle={styles.actionContent}
          testID="pantry-add-missing"
        >
          {t('check.addMissing')}
        </Button>
      </BottomBar>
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
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    minHeight: 56,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  text: { flex: 1 },
  chips: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
  action: { flex: 1 },
  actionContent: { minHeight: 48 },
});
