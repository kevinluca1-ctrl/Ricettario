// The shopping list for use in the shop: big tap targets, a progress bar, what the trip cost so
// far. The box ticks a line; tapping the line opens "Bought" for pack, price and store. A line
// that is ticked shows what was noted, and one button brings everything bought home.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, IconButton, ProgressBar, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { useCatalogQuery } from '@/db/DatabaseProvider';
import { listIngredients, localizedName, matchIngredients } from '@/db/repositories/ingredients';
import { foodResolver } from '@/db/repositories/spellings';
import type { ShoppingRow } from '@/db/repositories/pantry';
import type { StoreRow } from '@/db/repositories/prices';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useGuideFact } from '@/features/guide/store';
import { formatMoney } from '@/features/prices/prices';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { useLanguage } from '@/i18n/LanguageProvider';
import { fold } from '@/features/search/text';
import { spacing } from '@/theme';
import { Check, Card, Chip, ListRow, type Selection } from '@/ui';

import { groupByAisle, type Aisle } from '../aisles';
import { foodIcon, HOUSEHOLD_ICON } from '../foodIcons';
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
  onReceipt: () => void;
  /** The shop the list is sorted for, null for any. */
  store: StoreRow | null;
  onPickStore: () => void;
  aisleFor: (item: ShoppingRow) => Aisle;
  onClearChecked: () => void;
  /** The open items with their amounts written out, for sharing as text. */
  onShare: (items: { amount: string | null; name: string }[]) => void;
  selection: Selection;
  /** Whose list a line is on, while several are shown together. */
  homeNameOf?: (item: ShoppingRow) => string | null;
};

export function ShoppingListView({
  items,
  stores,
  onToggle,
  onOpen,
  householdOn,
  onAdd,
  onScan,
  onReceipt,
  store,
  onPickStore,
  aisleFor,
  onClearChecked,
  onShare,
  selection,
  homeNameOf,
}: Props) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language, unitLabel } = useRecipeFormat();
  const { language: uiLanguage } = useLanguage();
  const known = useCatalogQuery('ingredients', listIngredients);
  const resolve = useCatalogQuery('foodResolver', foodResolver);
  const [text, setText] = useState('');
  const [household, setHousehold] = useState(false);
  const [suggesting, setSuggesting] = useState(true);
  // A new key replaces the field after an add: it empties and keeps the keyboard for the next.
  const [round, setRound] = useState(0);
  useGuideFact('listed', round > 0);

  const amountText = (quantity: number | null, unit: string | null) =>
    quantity === null
      ? null
      : `${formatAmount(quantity, unit, language)}${unit ? ` ${unitLabel(unit, quantity)}` : ''}`;
  const amountOf = (item: ShoppingRow) => amountText(item.quantity, item.unit);

  const shown = householdOn ? items : items.filter((item) => item.kind === 'food');
  const open = shown.filter((item) => !item.checked);
  // The guide asks to tick off what was just written down, not everything.
  const newest = open.reduce<ShoppingRow | undefined>(
    (latest, item) => (latest && latest.createdAt >= item.createdAt ? latest : item),
    undefined,
  );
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
    (ingredient) => fold(localizedName(ingredient.names, uiLanguage)) === fold(text),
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
    // Kept as typed; when the name clearly means a known food ("Eggs"), it is linked to it.
    onAdd({ name, ingredientId: household ? null : resolve(name), household });
    reset();
  };

  const renderRow = (item: ShoppingRow) => {
    const planned = amountOf(item);
    const recipes = item.recipeIds.length;
    const details = [
      planned,
      recipes > 0 ? t('shopping.fromRecipes', { count: recipes }) : null,
      homeNameOf?.(item),
    ]
      .filter(Boolean)
      .join(' · ');
    const bought = item.checked
      ? [amountText(item.boughtQuantity, item.boughtUnit), storeName(item.storeId)]
          .filter(Boolean)
          .join(' · ')
      : null;
    return (
      <TouchableRipple
        key={item.id}
        {...selection.row(item.id, () => onOpen(item))}
        accessibilityRole={selection.active ? 'checkbox' : 'button'}
        accessibilityState={selection.active ? { checked: selection.has(item.id) } : {}}
        style={selection.has(item.id) && { backgroundColor: theme.colors.secondaryContainer }}
        testID={`shopping-${item.id}`}
      >
        <View style={styles.row}>
          <GuideTarget at={item.id === newest?.id ? 'shopping.tick' : []} shape="pill">
            <Check
              label={item.name}
              checked={item.checked}
              onPress={() => (selection.active ? selection.toggle(item.id) : onToggle(item))}
              testID={`shopping-check-${item.id}`}
            />
          </GuideTarget>
          <View style={styles.text}>
            <Text
              variant="titleMedium"
              style={item.checked ? styles.done : undefined}
              numberOfLines={2}
            >
              {item.name}
            </Text>
            {details ? (
              <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                {details}
              </Text>
            ) : null}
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
              {formatMoney(item.priceCents / 100, language)}
            </Text>
          ) : null}
        </View>
      </TouchableRipple>
    );
  };

  return (
    <View style={styles.list}>
      <View style={styles.add}>
        <GuideTarget at="shopping.add" shape="pill" style={styles.addInput}>
          <StableTextInput
            key={round}
            autoFocus={round > 0}
            label={household ? t('shopping.addHouseholdLabel') : t('shopping.addLabel')}
            value={text}
            onChangeText={(next) => {
              setText(next);
              setSuggesting(true);
            }}
            onSubmitEditing={submit}
            returnKeyType="done"
            testID="shopping-add"
            right={
              <StableTextInput.Icon icon="plus" onPress={submit} testID="shopping-add-button" />
            }
          />
        </GuideTarget>
        <IconButton
          mode="contained-tonal"
          icon="barcode-scan"
          size={24}
          style={styles.scan}
          onPress={onScan}
          accessibilityLabel={t('scan.open')}
          testID="shopping-scan"
        />
      </View>
      {suggestions.length > 0 ? (
        <Card testID="shopping-suggestions">
          {suggestions.map((ingredient, index) => (
            <ListRow
              key={ingredient.id}
              plain
              divider={index > 0}
              icon={foodIcon(ingredient.category)}
              title={localizedName(ingredient.names, uiLanguage)}
              onPress={() =>
                addIngredient(ingredient.id, localizedName(ingredient.names, uiLanguage))
              }
              testID={`shopping-suggest-${ingredient.id}`}
            />
          ))}
          {!typedIsKnown ? (
            <ListRow
              plain
              divider
              icon="pencil-outline"
              title={t('shopping.addAsTyped', { name: text.trim() })}
              onPress={submit}
              testID="shopping-suggest-typed"
            />
          ) : null}
        </Card>
      ) : null}
      <View style={styles.chips}>
        <Chip
          icon="storefront-outline"
          selected={store !== null}
          onPress={onPickStore}
          testID="shopping-store"
        >
          {store ? store.name : t('shopping.anyStore')}
        </Chip>
        {householdOn ? (
          <Chip
            icon={HOUSEHOLD_ICON}
            selected={household}
            onPress={() => setHousehold((on) => !on)}
            testID="shopping-add-household"
          >
            {t('household.title')}
          </Chip>
        ) : null}
        <Chip icon="receipt-text-outline" onPress={onReceipt} testID="shopping-receipt">
          {t('receipt.title')}
        </Chip>
        {open.length > 0 ? (
          <Chip
            icon="share-variant-outline"
            onPress={() =>
              onShare(open.map((item) => ({ amount: amountOf(item), name: item.name })))
            }
            testID="shopping-share"
          >
            {t('shopping.share')}
          </Chip>
        ) : null}
        {done.length > 0 ? (
          <Chip icon="broom" onPress={onClearChecked} testID="shopping-clear">
            {t('shopping.clearChecked')}
          </Chip>
        ) : null}
      </View>

      {done.length > 0 ? (
        <View style={styles.progress} testID="shopping-progress">
          <View style={styles.progressText}>
            <Text variant="titleSmall">
              {t('shopping.progress', { done: done.length, total: shown.length })}
            </Text>
            {spent > 0 ? (
              <Text variant="titleSmall" testID="shopping-spent">
                {t('shopping.spent', { value: formatMoney(spent / 100, language) })}
              </Text>
            ) : null}
          </View>
          <ProgressBar progress={done.length / shown.length} style={styles.bar} />
        </View>
      ) : null}

      {groupByAisle(food, aisleFor).map((group) => (
        <View key={group.aisle} style={styles.section} testID={`shopping-aisle-${group.aisle}`}>
          <View style={styles.head}>
            <Icon
              source={AISLE_ICONS[group.aisle]}
              size={18}
              color={group.aisle === 'done' ? theme.colors.onSurfaceVariant : theme.colors.primary}
            />
            <Text variant="titleSmall">{t(`aisles.${group.aisle}`)}</Text>
          </View>
          <Card quiet={group.aisle === 'done'}>{group.items.map(renderRow)}</Card>
        </View>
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
    </View>
  );
}

const AISLE_ICONS: Record<Aisle | 'done', string> = {
  produce: 'carrot',
  dairy: 'cheese',
  meatFish: 'food-steak',
  pantry: 'food-variant',
  spices: 'shaker-outline',
  drinks: 'cup-outline',
  other: 'basket-outline',
  done: 'cart-check',
};

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.md, gap: spacing.md },
  add: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  addInput: { flex: 1 },
  // The outlined field has 6 px above it for its label.
  scan: { width: 52, height: 52, margin: 0, marginTop: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  progress: { gap: spacing.sm, paddingHorizontal: spacing.xs },
  progressText: { flexDirection: 'row', justifyContent: 'space-between' },
  bar: { height: 6, borderRadius: 3 },
  section: { gap: spacing.sm },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingLeft: spacing.xs,
    paddingRight: spacing.md,
    paddingVertical: spacing.xs,
    minHeight: 56,
  },
  text: { flex: 1, paddingVertical: spacing.xs },
  done: { textDecorationLine: 'line-through', opacity: 0.6 },
});
