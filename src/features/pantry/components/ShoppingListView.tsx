// The shopping list for use in the shop: big tap targets, a progress bar, what the trip cost so
// far. The box ticks a line; tapping the line opens "Bought" for pack, price and store. A line
// that is ticked shows what was noted, and one button brings everything bought home.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Button,
  Checkbox,
  Chip,
  IconButton,
  List,
  ProgressBar,
  Surface,
  Text,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { useCatalogQuery } from '@/db/DatabaseProvider';
import {
  listIngredients,
  localizedName,
  matchIngredients,
  normalizeForSearch,
} from '@/db/repositories/ingredients';
import type { ShoppingRow } from '@/db/repositories/pantry';
import type { StoreRow } from '@/db/repositories/prices';
import { formatMoney } from '@/features/prices/prices';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';

import { groupByAisle } from '../aisles';
import { HouseholdCard } from './HouseholdCard';

type Props = {
  items: readonly ShoppingRow[];
  stores: readonly StoreRow[];
  /** Ticks or unticks the line (no sheet). */
  onToggle: (item: ShoppingRow) => void;
  /** Opens the "Bought" sheet for the line. */
  onOpen: (item: ShoppingRow) => void;
  /** Household items (not food) are tracked: shows their section and the way to add one. */
  householdOn: boolean;
  onAdd: (entry: { name: string; ingredientId: string | null; household: boolean }) => void;
  onScan: () => void;
  onMoveBought: () => void;
  onClearChecked: () => void;
  /** The open items with their amounts written out, for sharing as text. */
  onShare: (items: { amount: string | null; name: string }[]) => void;
};

export function ShoppingListView({
  items,
  stores,
  onToggle,
  onOpen,
  householdOn,
  onAdd,
  onScan,
  onMoveBought,
  onClearChecked,
  onShare,
}: Props) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language, unitLabel } = useRecipeFormat();
  const { language: uiLanguage } = useLanguage();
  const known = useCatalogQuery('ingredients', listIngredients);
  const [text, setText] = useState('');
  const [household, setHousehold] = useState(false);
  const [suggesting, setSuggesting] = useState(true);
  // A new key replaces the field after an add: it empties and keeps the keyboard for the next.
  const [round, setRound] = useState(0);

  const amountText = (quantity: number | null, unit: string | null) =>
    quantity === null
      ? null
      : `${formatAmount(quantity, unit, language)}${unit ? ` ${unitLabel(unit, quantity)}` : ''}`;
  const amountOf = (item: ShoppingRow) => amountText(item.quantity, item.unit);

  const shown = householdOn ? items : items.filter((item) => item.kind === 'food');
  const food = shown.filter((item) => item.kind === 'food');
  const things = shown.filter((item) => item.kind === 'household');
  const done = shown.filter((item) => item.checked);
  const spent = done.reduce((sum, item) => sum + (item.priceCents ?? 0), 0);
  const storeName = (id: string | null) => stores.find((store) => store.id === id)?.name ?? null;

  const suggestions =
    !household && suggesting && text.trim().length >= 2
      ? matchIngredients(known, text, uiLanguage, 5)
      : [];
  const typedIsKnown = suggestions.some(
    (ingredient) =>
      normalizeForSearch(localizedName(ingredient.names, uiLanguage)) === normalizeForSearch(text),
  );
  const reset = () => {
    setText('');
    setSuggesting(true);
    setRound((value) => value + 1);
  };
  const addIngredient = (ingredientId: string, name: string) => {
    onAdd({ name, ingredientId, household: false });
    reset();
  };
  const submit = () => {
    const name = text.trim();
    if (name === '') return;
    // A typed name that is exactly a known food is linked to it.
    const exact = suggestions.find(
      (ingredient) =>
        normalizeForSearch(localizedName(ingredient.names, uiLanguage)) ===
        normalizeForSearch(name),
    );
    if (exact) addIngredient(exact.id, localizedName(exact.names, uiLanguage));
    else {
      onAdd({ name, ingredientId: null, household });
      reset();
    }
  };

  const renderRow = (item: ShoppingRow) => {
    const planned = amountOf(item);
    const recipes = item.recipeIds.length;
    const bought = item.checked
      ? [amountText(item.boughtQuantity, item.boughtUnit), storeName(item.storeId)]
          .filter(Boolean)
          .join(' · ')
      : null;
    return (
      <TouchableRipple
        key={item.id}
        onPress={() => onOpen(item)}
        accessibilityRole="button"
        testID={`shopping-${item.id}`}
      >
        <View style={styles.row}>
          <Checkbox
            status={item.checked ? 'checked' : 'unchecked'}
            onPress={() => onToggle(item)}
            testID={`shopping-check-${item.id}`}
          />
          <View style={styles.text}>
            <Text
              variant="titleMedium"
              style={item.checked ? styles.done : undefined}
              numberOfLines={2}
            >
              {item.name}
            </Text>
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {[planned, recipes > 0 ? t('shopping.fromRecipes', { count: recipes }) : null]
                .filter(Boolean)
                .join(' · ')}
            </Text>
            {bought ? (
              <Text
                variant="bodySmall"
                style={{ color: theme.colors.primary }}
                testID={`shopping-bought-${item.id}`}
              >
                {t('shopping.boughtLine', { text: bought })}
              </Text>
            ) : null}
          </View>
          {item.checked && item.priceCents !== null ? (
            <Text variant="titleSmall" testID={`shopping-price-${item.id}`}>
              {t('priceTag', { value: formatMoney(item.priceCents / 100, language) })}
            </Text>
          ) : null}
        </View>
      </TouchableRipple>
    );
  };

  return (
    <View>
      {shown.length > 0 ? (
        <Surface style={styles.progress} elevation={1} testID="shopping-progress">
          <View style={styles.progressText}>
            <Text variant="titleMedium">
              {t('shopping.progress', { done: done.length, total: shown.length })}
            </Text>
            {spent > 0 ? (
              <Text variant="titleMedium" testID="shopping-spent">
                {t('shopping.spent', { value: formatMoney(spent / 100, language) })}
              </Text>
            ) : null}
          </View>
          <ProgressBar progress={shown.length === 0 ? 0 : done.length / shown.length} />
        </Surface>
      ) : null}

      <View style={styles.add}>
        <StableTextInput
          key={round}
          autoFocus={round > 0}
          mode="outlined"
          label={household ? t('shopping.addHouseholdLabel') : t('shopping.addLabel')}
          value={text}
          onChangeText={(next) => {
            setText(next);
            setSuggesting(true);
          }}
          onSubmitEditing={submit}
          returnKeyType="done"
          style={styles.addInput}
          testID="shopping-add"
          right={<StableTextInput.Icon icon="plus" onPress={submit} testID="shopping-add-button" />}
        />
        <IconButton
          mode="contained-tonal"
          icon="barcode-scan"
          size={28}
          onPress={onScan}
          accessibilityLabel={t('scan.open')}
          testID="shopping-scan"
        />
      </View>
      {householdOn ? (
        <View style={styles.kindRow}>
          <Chip
            icon="spray-bottle"
            selected={household}
            showSelectedOverlay
            onPress={() => setHousehold((on) => !on)}
            testID="shopping-add-household"
          >
            {t('household.title')}
          </Chip>
        </View>
      ) : null}
      {suggestions.length > 0 ? (
        <Surface style={styles.suggestions} elevation={2} testID="shopping-suggestions">
          {suggestions.map((ingredient) => (
            <List.Item
              key={ingredient.id}
              title={localizedName(ingredient.names, uiLanguage)}
              left={(p) => <List.Icon {...p} icon="food-apple-outline" />}
              onPress={() =>
                addIngredient(ingredient.id, localizedName(ingredient.names, uiLanguage))
              }
              testID={`shopping-suggest-${ingredient.id}`}
            />
          ))}
          {!typedIsKnown ? (
            <List.Item
              title={t('shopping.addAsTyped', { name: text.trim() })}
              left={(p) => <List.Icon {...p} icon="pencil-outline" />}
              onPress={() => {
                onAdd({ name: text.trim(), ingredientId: null, household: false });
                reset();
              }}
              testID="shopping-suggest-typed"
            />
          ) : null}
        </Surface>
      ) : null}

      {groupByAisle(food).map((group) => (
        <Surface
          key={group.aisle}
          style={styles.card}
          elevation={1}
          testID={`shopping-aisle-${group.aisle}`}
        >
          <Text variant="titleSmall" style={styles.aisle}>
            {t(`aisles.${group.aisle}`)}
          </Text>
          {group.items.map(renderRow)}
        </Surface>
      ))}
      {householdOn && things.length > 0 ? (
        <HouseholdCard
          title={t('household.title')}
          count={things.length}
          testID="shopping-household"
        >
          {things.map(renderRow)}
        </HouseholdCard>
      ) : null}

      {shown.some((item) => !item.checked) ? (
        <View style={styles.actions}>
          <Button
            icon="share-variant-outline"
            onPress={() =>
              onShare(
                shown
                  .filter((item) => !item.checked)
                  .map((item) => ({ amount: amountOf(item), name: item.name })),
              )
            }
            testID="shopping-share"
          >
            {t('shopping.share')}
          </Button>
        </View>
      ) : null}
      {done.length > 0 ? (
        <Surface style={styles.moveCard} elevation={2}>
          <Button
            mode="contained"
            icon="fridge-outline"
            contentStyle={styles.moveContent}
            onPress={onMoveBought}
            testID="shopping-move"
          >
            {t('shopping.moveBought', { count: done.length })}
          </Button>
          <Button onPress={onClearChecked} testID="shopping-clear">
            {t('shopping.clearChecked')}
          </Button>
        </Surface>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  progress: {
    marginHorizontal: spacing.md,
    padding: spacing.md,
    borderRadius: 16,
    gap: spacing.sm,
  },
  progressText: { flexDirection: 'row', justifyContent: 'space-between' },
  kindRow: { flexDirection: 'row', paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  suggestions: {
    marginHorizontal: spacing.md,
    marginTop: spacing.xs,
    borderRadius: 12,
    overflow: 'hidden',
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
  },
  addInput: { flex: 1 },
  card: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    borderRadius: 16,
    overflow: 'hidden',
  },
  aisle: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xs },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    minHeight: 64,
  },
  text: { flex: 1, paddingVertical: spacing.xs },
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
  actions: { padding: spacing.md, gap: spacing.sm },
  moveCard: { margin: spacing.md, padding: spacing.sm, borderRadius: 16, gap: spacing.xs },
  moveContent: { paddingVertical: spacing.xs },
});
