// One food from a photo of a shelf, opened to correct it: name and food, amount and place.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { localizedName, matchIngredients, type IngredientRow } from '@/db/repositories/ingredients';
import { STORAGE_LOCATIONS } from '@/db/schema/types';
import { FoodSuggestionList } from '@/features/ingredients/FoodSuggestionList';
import type { FoodResolver } from '@/features/ingredients/resolveFood';
import { AmountFields } from '@/features/pantry/components/AmountFields';
import { numberToInput, parseQuantity } from '@/features/recipes/format';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Chip, StableTextInput } from '@/ui';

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
  const [location, setLocation] = useState(row.location);

  const parsed = parseQuantity(quantity);
  const quantityBad = !parsed.ok || (parsed.value !== null && parsed.value <= 0);
  const nameBad = name.trim() === '';
  const foodId = picked ?? (name === row.name ? row.ingredientId : resolve(name));
  const food = foods.find((item) => item.id === foodId);
  const suggestions = suggest ? matchIngredients(foods, name, language, 4) : [];

  const apply = () => {
    if (quantityBad || nameBad) return;
    const amount = parsed.ok ? parsed.value : null;
    onApply({
      ...row,
      name: name.trim(),
      ingredientId: foodId,
      taught: picked !== null,
      quantity: amount,
      unit: amount === null ? null : (unit ?? 'pc'),
      location,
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
              mode="outlined"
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
            <View style={styles.chips}>
              {STORAGE_LOCATIONS.map((place) => (
                <Chip
                  key={place}
                  selected={location === place}
                  onPress={() => setLocation(place)}
                  testID={`shelf-line-place-${place}`}
                >
                  {t(`locations.${place}`)}
                </Chip>
              ))}
            </View>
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
