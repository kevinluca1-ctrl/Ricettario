// One food from a photo of a shelf, opened to correct it: name and food, amount and place.
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { localizedName, matchIngredients, type IngredientRow } from '@/db/repositories/ingredients';
import { FoodSuggestionList } from '@/features/ingredients/FoodSuggestionList';
import type { FoodResolver } from '@/features/ingredients/resolveFood';
import { AmountFields } from '@/features/pantry/components/AmountFields';
import { numberToInput, parseQuantity } from '@/features/recipes/format';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { StableTextInput } from '@/ui';

import { PlacePicker } from '@/features/pantry/components/PlacePicker';
import type { WhereToPut } from '@/features/pantry/homes';
import { isIsoDate } from '@/features/pantry/components/InventoryDialog';
import { usePlaces } from '@/features/pantry/usePlaces';
import type { ShelfRow } from '../shelf';

type Props = {
  row: ShelfRow;
  foods: readonly IngredientRow[];
  resolve: FoodResolver;
  onCancel: () => void;
  onApply: (row: ShelfRow) => void;
};

export function ShelfRowDialog({ row, foods, resolve, onCancel, onApply }: Props) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language } = useLanguage();
  const [name, setName] = useState(row.name);
  const [picked, setPicked] = useState<string | null>(row.taught ? row.ingredientId : null);
  const [suggest, setSuggest] = useState(false);
  const [quantity, setQuantity] = useState(numberToInput(row.quantity, language));
  const [unit, setUnit] = useState<string | null>(row.unit);
  const places = usePlaces();
  const [where, setWhere] = useState<WhereToPut>(row);
  const [placeChosen, setPlaceChosen] = useState(false);
  const newPlace = placeChosen ? null : row.newPlace;
  const dated = row.expiresOn !== undefined;
  const [expires, setExpires] = useState(row.expiresOn ?? '');
  const dateBad = expires.trim() !== '' && !isIsoDate(expires.trim());

  const parsed = parseQuantity(quantity);
  const quantityBad = !parsed.ok || (parsed.value !== null && parsed.value <= 0);
  const nameBad = name.trim() === '';
  const foodId = picked ?? (name === row.name ? row.ingredientId : resolve(name));
  const food = foods.find((item) => item.id === foodId);
  const suggestions = suggest ? matchIngredients(foods, name, language, 4) : [];

  const apply = () => {
    if (quantityBad || nameBad || dateBad) return;
    const amount = parsed.ok ? parsed.value : null;
    onApply({
      ...row,
      name: name.trim(),
      ingredientId: foodId,
      taught: picked !== null,
      quantity: amount,
      unit: amount === null ? null : (unit ?? 'pc'),
      location: where.location,
      placeId: where.placeId,
      ...(dated ? { expiresOn: expires.trim() || null } : {}),
      ...(placeChosen ? { newPlace: null } : {}),
      include: true,
    });
  };

  return (
    <Portal>
      <Dialog visible onDismiss={onCancel} style={styles.dialog} testID="shelf-line">
        <Dialog.Title>{t('shelf.edit')}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <StableTextInput
              label={t('receipt.nameLabel')}
              value={name}
              error={nameBad}
              onChangeText={(text) => {
                setName(text);
                setPicked(null);
                setSuggest(true);
              }}
              testID="shelf-line-name"
            />
            <FoodSuggestionList
              foods={suggestions}
              language={language}
              testID="shelf-line-food"
              onPick={(item) => {
                setPicked(item.id);
                setSuggest(false);
              }}
            />
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {food
                ? `${t('dialog.linked')} ${localizedName(food.names, language)}`
                : t('dialog.notLinked')}
            </Text>
            <AmountFields
              label={t('shelf.amount')}
              quantity={quantity}
              onQuantity={setQuantity}
              unit={unit}
              onUnit={setUnit}
              error={quantityBad}
              testID="shelf-line-amount"
            />
            <Text variant="titleSmall">{t('dialog.location')}</Text>
            {newPlace ? (
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('dictate.newPlace', {
                  place: newPlace.spot
                    ? t('homes.placeAt', {
                        place: t(`locations.${newPlace.kind}`),
                        spot: newPlace.spot,
                      })
                    : t(`locations.${newPlace.kind}`),
                })}
              </Text>
            ) : null}
            <PlacePicker
              from={places}
              value={newPlace ? null : where}
              onChange={(next) => {
                setWhere(next);
                setPlaceChosen(true);
              }}
              testID="shelf-line-place"
            />
            {dated ? (
              <StableTextInput
                label={t('dialog.expires')}
                value={expires}
                error={dateBad}
                autoCapitalize="none"
                keyboardType="numbers-and-punctuation"
                testID="shelf-line-expires"
                onChangeText={setExpires}
              />
            ) : null}
            {dateBad ? <HelperText type="error">{t('dialog.invalidDate')}</HelperText> : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onCancel}>{t('dialog.cancel')}</Button>
          <Button mode="contained" onPress={apply} testID="shelf-line-apply">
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
});
