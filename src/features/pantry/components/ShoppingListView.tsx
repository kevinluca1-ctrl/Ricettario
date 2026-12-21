// The shopping list for use in the shop: big tap targets, a progress bar, what the trip cost so
// far. The box ticks a line; tapping the line opens "Bought" for pack, price and store. A line
// that is ticked shows what was noted, and one button brings everything bought home.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  Button,
  Checkbox,
  IconButton,
  ProgressBar,
  Surface,
  Text,
  TouchableRipple,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import type { ShoppingRow } from '@/db/repositories/pantry';
import type { StoreRow } from '@/db/repositories/prices';
import { formatMoney } from '@/features/prices/prices';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { spacing } from '@/theme';

import { groupByAisle } from '../aisles';

type Props = {
  items: readonly ShoppingRow[];
  stores: readonly StoreRow[];
  /** Ticks or unticks the line (no sheet). */
  onToggle: (item: ShoppingRow) => void;
  /** Opens the "Bought" sheet for the line. */
  onOpen: (item: ShoppingRow) => void;
  onAdd: (name: string) => void;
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
  onAdd,
  onScan,
  onMoveBought,
  onClearChecked,
  onShare,
}: Props) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language, unitLabel } = useRecipeFormat();
  const [text, setText] = useState('');

  const amountText = (quantity: number | null, unit: string | null) =>
    quantity === null
      ? null
      : `${formatAmount(quantity, unit, language)}${unit ? ` ${unitLabel(unit, quantity)}` : ''}`;
  const amountOf = (item: ShoppingRow) => amountText(item.quantity, item.unit);

  const done = items.filter((item) => item.checked);
  const spent = done.reduce((sum, item) => sum + (item.priceCents ?? 0), 0);
  const storeName = (id: string | null) => stores.find((store) => store.id === id)?.name ?? null;
  const submit = () => {
    if (text.trim() === '') return;
    onAdd(text.trim());
    setText('');
  };

  return (
    <View>
      {items.length > 0 ? (
        <Surface style={styles.progress} elevation={1} testID="shopping-progress">
          <View style={styles.progressText}>
            <Text variant="titleMedium">
              {t('shopping.progress', { done: done.length, total: items.length })}
            </Text>
            {spent > 0 ? (
              <Text variant="titleMedium" testID="shopping-spent">
                {t('shopping.spent', { value: formatMoney(spent / 100, language) })}
              </Text>
            ) : null}
          </View>
          <ProgressBar progress={items.length === 0 ? 0 : done.length / items.length} />
        </Surface>
      ) : null}

      <View style={styles.add}>
        <StableTextInput
          mode="outlined"
          label={t('shopping.addLabel')}
          value={text}
          onChangeText={setText}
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

      {groupByAisle(items).map((group) => (
        <Surface
          key={group.aisle}
          style={styles.card}
          elevation={1}
          testID={`shopping-aisle-${group.aisle}`}
        >
          <Text variant="titleSmall" style={styles.aisle}>
            {t(`aisles.${group.aisle}`)}
          </Text>
          {group.items.map((item) => {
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
          })}
        </Surface>
      ))}

      {items.some((item) => !item.checked) ? (
        <View style={styles.actions}>
          <Button
            icon="share-variant-outline"
            onPress={() =>
              onShare(
                items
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
