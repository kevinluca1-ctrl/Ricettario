// One line of a receipt, opened to correct it: name and food, what it is, count, content per
// pack, the price of the line and where it goes. Nothing is saved to the stock here.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { localizedName, matchIngredients, type IngredientRow } from '@/db/repositories/ingredients';
import { STORAGE_LOCATIONS } from '@/db/schema/types';
import type { FoodResolver } from '@/features/ingredients/resolveFood';
import { foodIcon } from '@/features/pantry/foodIcons';
import { AmountFields } from '@/features/pantry/components/AmountFields';
import { parsePriceCents } from '@/features/pantry/components/BoughtDialog';
import { numberToInput, parseQuantity } from '@/features/recipes/format';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Card, Chip, ListRow, StableTextInput } from '@/ui';

import type { ReceiptRow, RowKind } from '../receipt';

const KINDS: readonly { kind: RowKind; key: 'foodKind' | 'householdKind' | 'ignoreKind' }[] = [
  { kind: 'food', key: 'foodKind' },
  { kind: 'household', key: 'householdKind' },
  { kind: 'ignore', key: 'ignoreKind' },
];

type Props = {
  row: ReceiptRow;
  foods: readonly IngredientRow[];
  resolve: FoodResolver;
  onCancel: () => void;
  onApply: (row: ReceiptRow) => void;
};

export function ReceiptLineDialog({ row, foods, resolve, onCancel, onApply }: Props) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language } = useLanguage();
  const [name, setName] = useState(row.name);
  const [picked, setPicked] = useState<string | null>(row.taught ? row.ingredientId : null);
  const [suggest, setSuggest] = useState(false);
  // A line that was left out is opened to bring it in.
  const [kind, setKind] = useState<RowKind>(
    row.include ? row.kind : row.sourceKind === 'household' ? 'household' : 'food',
  );
  const [count, setCount] = useState(numberToInput(row.count, language));
  const [quantity, setQuantity] = useState(numberToInput(row.packQuantity, language));
  const [unit, setUnit] = useState<string | null>(row.unit);
  const [price, setPrice] = useState(
    row.lineCents === null ? '' : numberToInput(row.lineCents / 100, language),
  );
  const [location, setLocation] = useState(row.location);

  const parsedCount = parseQuantity(count);
  const countBad = !parsedCount.ok || parsedCount.value === null || parsedCount.value <= 0;
  const parsedQuantity = parseQuantity(quantity);
  const quantityBad =
    !parsedQuantity.ok || (parsedQuantity.value !== null && parsedQuantity.value <= 0);
  const priceCents = parsePriceCents(price);
  const priceBad = priceCents === undefined;
  const nameBad = name.trim() === '';

  const foodId = picked ?? (name === row.name ? row.ingredientId : resolve(name));
  const food = foods.find((item) => item.id === foodId);
  const suggestions = suggest ? matchIngredients(foods, name, language, 4) : [];

  const apply = () => {
    if (countBad || quantityBad || priceBad || nameBad) return;
    const amount = parsedQuantity.ok ? parsedQuantity.value : null;
    onApply({
      ...row,
      name: name.trim(),
      kind,
      include: kind !== 'ignore',
      ingredientId: kind === 'food' ? foodId : null,
      taught: kind === 'food' && picked !== null,
      count: parsedCount.ok ? (parsedCount.value ?? 1) : 1,
      packQuantity: amount,
      unit: amount === null ? null : (unit ?? 'pc'),
      lineCents: priceCents ?? null,
      location,
    });
  };

  return (
    <Portal>
      <Dialog visible onDismiss={onCancel} style={styles.dialog} testID="receipt-line">
        <Dialog.Title>{t('receipt.edit')}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {t('receipt.printed', { text: row.text })}
            </Text>
            <StableTextInput
              mode="outlined"
              label={t('receipt.nameLabel')}
              value={name}
              error={nameBad}
              onChangeText={(text) => {
                setName(text);
                setPicked(null);
                setSuggest(true);
              }}
              testID="receipt-line-name"
            />
            {kind === 'food' && suggestions.length > 0 ? (
              <Card quiet>
                {suggestions.map((item, index) => (
                  <ListRow
                    key={item.id}
                    plain
                    divider={index > 0}
                    icon={foodIcon(item.category)}
                    title={localizedName(item.names, language)}
                    onPress={() => {
                      setPicked(item.id);
                      setSuggest(false);
                    }}
                    testID={`receipt-line-food-${item.id}`}
                  />
                ))}
              </Card>
            ) : null}
            {kind === 'food' ? (
              <Text
                variant="bodySmall"
                style={{ color: theme.colors.onSurfaceVariant }}
                testID="receipt-line-linked"
              >
                {food
                  ? `${t('dialog.linked')} ${localizedName(food.names, language)}`
                  : t('dialog.notLinked')}
              </Text>
            ) : null}

            <Text variant="titleSmall">{t('receipt.kind')}</Text>
            <View style={styles.chips}>
              {KINDS.map((option) => (
                <Chip
                  key={option.kind}
                  selected={kind === option.kind}
                  onPress={() => setKind(option.kind)}
                  testID={`receipt-line-kind-${option.kind}`}
                >
                  {t(`receipt.${option.key}`)}
                </Chip>
              ))}
            </View>

            <View style={styles.pair}>
              <StableTextInput
                mode="outlined"
                label={t('receipt.countLabel')}
                value={count}
                keyboardType="decimal-pad"
                error={countBad}
                style={styles.half}
                onChangeText={setCount}
                testID="receipt-line-count"
              />
              <StableTextInput
                mode="outlined"
                label={t('receipt.linePrice')}
                value={price}
                keyboardType="decimal-pad"
                error={priceBad}
                style={styles.half}
                onChangeText={setPrice}
                testID="receipt-line-price"
              />
            </View>
            {countBad ? <HelperText type="error">{t('receipt.badCount')}</HelperText> : null}
            {priceBad ? <HelperText type="error">{t('bought.invalidPrice')}</HelperText> : null}
            <AmountFields
              label={t('receipt.packLabel')}
              quantity={quantity}
              onQuantity={setQuantity}
              unit={unit}
              onUnit={setUnit}
              error={quantityBad}
              testID="receipt-line-pack"
            />

            <Text variant="titleSmall">{t('dialog.location')}</Text>
            <View style={styles.chips}>
              {STORAGE_LOCATIONS.map((place) => (
                <Chip
                  key={place}
                  selected={location === place}
                  onPress={() => setLocation(place)}
                  testID={`receipt-line-place-${place}`}
                >
                  {t(`locations.${place}`)}
                </Chip>
              ))}
            </View>
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onCancel}>{t('dialog.cancel')}</Button>
          <Button mode="contained" onPress={apply} testID="receipt-line-apply">
            {t('receipt.apply')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '92%' },
  scroll: { paddingHorizontal: 0 },
  content: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pair: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
});
