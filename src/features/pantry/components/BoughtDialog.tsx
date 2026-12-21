// "Bought": what went into the cart. The pack (amount and unit), what it cost and where. All of
// it is optional and a mistake is shown next to the field, so saving never fails silently. The
// price is for the whole pack; the unit price shows while typing.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import type { ShoppingRow } from '@/db/repositories/pantry';
import type { StoreRow } from '@/db/repositories/prices';
import { displayUnitPrice, formatMoney, unitPriceOf } from '@/features/prices/prices';
import { formatAmount, numberToInput, parseQuantity } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { spacing } from '@/theme';

import { Chip } from '@/ui';

import { AISLES, type Aisle } from '../aisles';
import { AmountFields } from './AmountFields';
import { NO_STORE, StorePicker, type StoreChoice } from './StorePicker';

export type BoughtAnswer = {
  quantity: number | null;
  unit: string | null;
  priceCents: number | null;
  store: StoreChoice;
};

type Props = {
  /** The line being bought; undefined hides the dialog. */
  item: ShoppingRow | undefined;
  stores: readonly StoreRow[];
  lastStoreId: string | null;
  onCancel: () => void;
  onSave: (answer: BoughtAnswer) => void;
  /** Takes a ticked line back out of the cart. */
  onUnbuy: () => void;
  /** Where the food stands in the shop, and how to correct it. Off for unknown foods. */
  aisle?: { value: Aisle; storeName: string | null; onChange: (aisle: Aisle) => void };
};

export function BoughtDialog(props: Props) {
  if (!props.item) return null;
  return <Content key={props.item.id} {...props} item={props.item} />;
}

/** "1,29" or "1.29" as euro cents; null for nothing, undefined for something unreadable. */
export function parsePriceCents(text: string): number | null | undefined {
  const parsed = parseQuantity(text);
  if (!parsed.ok || (parsed.value !== null && parsed.value < 0)) return undefined;
  return parsed.value === null ? null : Math.round(parsed.value * 100);
}

function Content({
  item,
  stores,
  lastStoreId,
  onCancel,
  onSave,
  onUnbuy,
  aisle,
}: Props & { item: ShoppingRow }) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language, unitLabel } = useRecipeFormat();
  const startQuantity = item.boughtQuantity ?? item.quantity;
  const startUnit = item.boughtUnit ?? item.unit;
  const [quantity, setQuantity] = useState(numberToInput(startQuantity, language));
  const [unit, setUnit] = useState<string | null>(startUnit);
  const [price, setPrice] = useState(
    item.priceCents === null ? '' : numberToInput(item.priceCents / 100, language),
  );
  const [store, setStore] = useState<StoreChoice>(
    item.storeId || lastStoreId
      ? { storeId: item.storeId ?? lastStoreId, newName: null }
      : NO_STORE,
  );
  const [submitted, setSubmitted] = useState(false);

  const parsedQuantity = parseQuantity(quantity);
  const quantityBad =
    !parsedQuantity.ok || (parsedQuantity.value !== null && parsedQuantity.value <= 0);
  const priceCents = parsePriceCents(price);
  const priceBad = priceCents === undefined;
  const amount = parsedQuantity.ok ? parsedQuantity.value : null;

  const unitPrice =
    typeof priceCents === 'number' && amount !== null && amount > 0
      ? unitPriceOf({ priceCents, packQuantity: amount, packUnit: unit ?? 'pc' })
      : null;
  const shown = unitPrice ? displayUnitPrice(unitPrice) : null;
  const unitPriceText = shown
    ? shown.per === 'kg'
      ? t('price.perKg', { value: formatMoney(shown.value, language) })
      : shown.per === 'l'
        ? t('price.perL', { value: formatMoney(shown.value, language) })
        : t('price.perUnit', { value: formatMoney(shown.value, language) })
    : null;

  const planned =
    item.quantity === null
      ? null
      : `${formatAmount(item.quantity, item.unit, language)}${item.unit ? ` ${unitLabel(item.unit, item.quantity)}` : ''}`;

  const save = () => {
    setSubmitted(true);
    if (quantityBad || priceBad) return;
    onSave({
      quantity: amount,
      // An amount without a unit is a number of pieces.
      unit: amount === null ? null : (unit ?? 'pc'),
      priceCents: priceCents ?? null,
      store,
    });
  };

  return (
    <Portal>
      <Dialog visible onDismiss={onCancel} style={styles.dialog}>
        <Dialog.Title>{item.name}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {planned ? (
              <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('bought.planned', { amount: planned })}
              </Text>
            ) : null}
            <AmountFields
              label={t('bought.quantity')}
              quantity={quantity}
              onQuantity={setQuantity}
              unit={unit}
              onUnit={setUnit}
              error={submitted && quantityBad}
              testID="bought"
            />
            {submitted && quantityBad ? (
              <HelperText type="error">{t('bought.invalidQuantity')}</HelperText>
            ) : null}
            <StableTextInput
              mode="outlined"
              label={t('bought.price')}
              value={price}
              keyboardType="decimal-pad"
              error={submitted && priceBad}
              right={<StableTextInput.Affix text="€" />}
              testID="bought-price"
              onChangeText={setPrice}
            />
            <HelperText type={submitted && priceBad ? 'error' : 'info'} testID="bought-unit-price">
              {submitted && priceBad
                ? t('bought.invalidPrice')
                : (unitPriceText ?? t('bought.priceHint'))}
            </HelperText>
            <Text variant="labelLarge">{t('price.store')}</Text>
            <StorePicker stores={stores} value={store} onChange={setStore} testID="bought-store" />
            {aisle ? (
              <View style={styles.aisle}>
                <Text variant="labelLarge">
                  {aisle.storeName
                    ? t('bought.aisleAt', { store: aisle.storeName })
                    : t('bought.aisle')}
                </Text>
                <View style={styles.aisles}>
                  {AISLES.map((option) => (
                    <Chip
                      key={option}
                      selected={aisle.value === option}
                      onPress={() => aisle.onChange(option)}
                      testID={`bought-aisle-${option}`}
                    >
                      {t(`aisles.${option}`)}
                    </Chip>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          {item.checked ? (
            <Button onPress={onUnbuy} testID="bought-undo" textColor={theme.colors.error}>
              {t('bought.unbuy')}
            </Button>
          ) : null}
          <Button onPress={onCancel} testID="bought-cancel">
            {t('bought.skip')}
          </Button>
          <Button mode="contained" onPress={save} testID="bought-save">
            {t('bought.done')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '92%' },
  scroll: { paddingHorizontal: 0 },
  aisle: { gap: spacing.sm, marginTop: spacing.md },
  aisles: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  content: { padding: spacing.md, gap: spacing.xs },
});
