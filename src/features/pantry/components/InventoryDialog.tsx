// Adds or edits one item at home. The name finds a known food while typing; a name that
// matches nothing is kept exactly as typed.
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Switch, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { useCatalogQuery, useDbQuery } from '@/db/DatabaseProvider';
import { listIngredients, matchIngredients } from '@/db/repositories/ingredients';
import { foodResolver } from '@/db/repositories/spellings';
import type { FoodResolver } from '@/features/ingredients/resolveFood';
import type { InventoryInput, InventoryRow } from '@/db/repositories/pantry';
import { listStores, type StoreRow } from '@/db/repositories/prices';
import { AmountFields } from './AmountFields';
import { parsePriceCents } from './BoughtDialog';
import { numberToInput, parseOptionalNumber } from '@/features/recipes/format';
import { GuideHint } from '@/features/guide/GuideHint';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useGuideFact } from '@/features/guide/store';
import { RevealScroll } from '@/ui';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { FoodSuggestionList } from '@/features/ingredients/FoodSuggestionList';
import { spacing } from '@/theme';
import { PlacePicker } from '@/features/pantry/components/PlacePicker';
import { StorePicker, type StoreChoice } from '@/features/pantry/components/StorePicker';
import type { WhereToPut } from '@/features/pantry/homes';
import { usePlaces, type Places } from '@/features/pantry/usePlaces';

export const isIsoDate = (text: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
};

type Props = {
  /** The item to edit, or null to add one. Undefined hides the dialog. */
  item: InventoryRow | null | undefined;
  /** Where a new item goes by default (the section the user added from). */
  defaultPlaceId?: string | null;
  /** Household items (not food) are tracked: offers the switch to mark an item as one. */
  householdOn?: boolean;
  onDismiss: () => void;
  /** The shop comes separately: a typed name becomes a new shop only on saving. */
  onSave: (input: InventoryInput, store: StoreChoice) => void;
  onDelete?: () => void;
};

export function InventoryDialog(props: Props) {
  const all = useCatalogQuery('ingredients', listIngredients);
  const resolve = useCatalogQuery('foodResolver', foodResolver);
  const places = usePlaces();
  const stores = useDbQuery((db) => listStores(db, { includeHidden: true }));
  const { item } = props;
  if (item === undefined) return null;
  return (
    <Content
      key={item?.id ?? 'new'}
      {...props}
      item={item}
      all={all}
      resolve={resolve}
      places={places}
      stores={stores.filter((store) => !store.isHidden || store.id === item?.storeId)}
    />
  );
}

function Content({
  item,
  defaultPlaceId = null,
  householdOn = false,
  onDismiss,
  onSave,
  onDelete,
  all,
  resolve,
  places,
  stores,
}: Props & {
  item: InventoryRow | null;
  all: ReturnType<typeof listIngredients>;
  resolve: FoodResolver;
  places: Places;
  stores: readonly StoreRow[];
}) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language } = useRecipeFormat();
  const [name, setName] = useState(item?.name ?? '');
  const [ingredientId, setIngredientId] = useState<string | null>(item?.ingredientId ?? null);
  const [quantity, setQuantity] = useState(numberToInput(item?.quantity ?? null, language));
  const [unit, setUnit] = useState<string | null>(item?.unit ?? null);
  const [where, setWhere] = useState<WhereToPut>(
    item ?? { location: 'pantry', placeId: defaultPlaceId },
  );
  const [expires, setExpires] = useState(item?.expiresOn ?? '');
  const [price, setPrice] = useState(
    item?.priceCents == null ? '' : numberToInput(item.priceCents / 100, language),
  );
  const [store, setStore] = useState<StoreChoice>({
    storeId: item?.storeId ?? null,
    newName: null,
  });
  const [isHousehold, setIsHousehold] = useState(item?.kind === 'household');
  const [suggest, setSuggest] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  useGuideFact('dialog', 'stock');
  useGuideFact('dialogText', name);
  useGuideFact('dialogAmount', quantity);

  const parsed = parseOptionalNumber(quantity);
  const dateBad = expires.trim() !== '' && !isIsoDate(expires.trim());
  const priceCents = parsePriceCents(price);
  const priceBad = priceCents === undefined;
  const nameBad = submitted && name.trim() === '';
  // Picked from the list, or a typed name that clearly means a known food.
  const linkedId = ingredientId ?? resolve(name);
  const suggestions = suggest ? matchIngredients(all, name, language, 5) : [];

  const save = () => {
    setSubmitted(true);
    if (name.trim() === '' || !parsed.ok || dateBad || priceBad) return;
    onSave(
      {
        name,
        ingredientId: isHousehold ? null : linkedId,
        quantity: parsed.value,
        unit: parsed.value === null ? null : unit,
        location: where.location,
        placeId: where.placeId,
        expiresOn: expires.trim() === '' ? null : expires.trim(),
        priceCents: priceCents ?? null,
        kind: isHousehold ? 'household' : 'food',
      },
      store,
    );
  };

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title>{item ? t('dialog.editTitle') : t('dialog.addTitle')}</Dialog.Title>
        <GuideHint inset={spacing.md} at={['pantry.name', 'pantry.amount', 'pantry.keep']} />
        <Dialog.ScrollArea style={styles.scroll}>
          <RevealScroll contentContainerStyle={styles.content}>
            <GuideTarget at="pantry.name" shape="pill">
              <StableTextInput
                label={t('dialog.name')}
                value={name}
                autoFocus={!item}
                error={nameBad}
                testID="pantry-name"
                onChangeText={(text) => {
                  setName(text);
                  setIngredientId(null);
                  setSuggest(true);
                }}
                right={
                  linkedId && !isHousehold ? (
                    <StableTextInput.Icon icon="link-variant" />
                  ) : undefined
                }
              />
            </GuideTarget>
            {nameBad ? <HelperText type="error">{t('dialog.name')}</HelperText> : null}
            <FoodSuggestionList
              foods={suggestions}
              language={language}
              testID="pantry-suggestion"
              onPick={(food, foodName) => {
                setName(foodName);
                setIngredientId(food.id);
                if (unit === null && food.defaultUnit) setUnit(food.defaultUnit);
                setSuggest(false);
              }}
            />
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {linkedId ? t('dialog.linked') : t('dialog.notLinked')}
            </Text>
            {householdOn || isHousehold ? (
              <View style={styles.row}>
                <Text variant="bodyMedium" style={styles.quantity}>
                  {t('household.itemSwitch')}
                </Text>
                <Switch
                  value={isHousehold}
                  onValueChange={setIsHousehold}
                  testID="pantry-household"
                />
              </View>
            ) : null}

            <AmountFields
              label={t('dialog.quantity')}
              quantity={quantity}
              onQuantity={setQuantity}
              unit={unit}
              onUnit={setUnit}
              allowNone
              error={!parsed.ok}
              guide="pantry.amount"
              testID="pantry"
            />

            <Text variant="labelLarge">{t('dialog.location')}</Text>
            <PlacePicker from={places} value={where} onChange={setWhere} testID="pantry-location" />

            <StableTextInput
              label={t('dialog.expires')}
              value={expires}
              error={dateBad}
              autoCapitalize="none"
              keyboardType="numbers-and-punctuation"
              testID="pantry-expires"
              onChangeText={setExpires}
            />
            {dateBad ? <HelperText type="error">{t('dialog.invalidDate')}</HelperText> : null}

            <StableTextInput
              label={t('bought.price')}
              value={price}
              keyboardType="decimal-pad"
              error={priceBad}
              right={<StableTextInput.Affix text="€" />}
              testID="pantry-price"
              onChangeText={setPrice}
            />
            {priceBad ? <HelperText type="error">{t('bought.invalidPrice')}</HelperText> : null}

            <StorePicker stores={stores} value={store} onChange={setStore} testID="pantry-store" />
          </RevealScroll>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          {item && onDelete ? (
            <Button onPress={onDelete} testID="pantry-delete" textColor={theme.colors.error}>
              {t('dialog.delete')}
            </Button>
          ) : null}
          <Button onPress={onDismiss}>{t('dialog.cancel')}</Button>
          <GuideTarget at="pantry.keep" shape="pill" style={styles.save}>
            <Button onPress={save} testID="pantry-save">
              {t('dialog.save')}
            </Button>
          </GuideTarget>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '90%' },
  scroll: { paddingHorizontal: 0 },
  save: { marginLeft: spacing.sm },
  content: { padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  quantity: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
