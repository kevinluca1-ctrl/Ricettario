// Adds or edits one item at home. The name finds a known food while typing; a name that
// matches nothing is kept exactly as typed.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Dialog,
  HelperText,
  List,
  Menu,
  Portal,
  Switch,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { useCatalogQuery } from '@/db/DatabaseProvider';
import { listIngredients, localizedName, matchIngredients } from '@/db/repositories/ingredients';
import { foodResolver } from '@/db/repositories/spellings';
import type { FoodResolver } from '@/features/ingredients/resolveFood';
import type { InventoryInput, InventoryRow } from '@/db/repositories/pantry';
import { STORAGE_LOCATIONS, type StorageLocation } from '@/db/schema/types';
import { parsePriceCents } from './BoughtDialog';
import { numberToInput, parseOptionalNumber } from '@/features/recipes/format';
import { UNIT_GROUPS } from '@/features/recipes/units';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { spacing } from '@/theme';
import { Chip } from '@/ui';

/** Units that make sense for an amount at home. */
const STOCK_UNITS = [
  ...UNIT_GROUPS.weight,
  ...UNIT_GROUPS.volume,
  ...UNIT_GROUPS.spoons,
  ...UNIT_GROUPS.pieces,
] as const;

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
  defaultLocation?: StorageLocation;
  /** Household items (not food) are tracked: offers the switch to mark an item as one. */
  householdOn?: boolean;
  onDismiss: () => void;
  onSave: (input: InventoryInput) => void;
  onDelete?: () => void;
};

export function InventoryDialog(props: Props) {
  const all = useCatalogQuery('ingredients', listIngredients);
  const resolve = useCatalogQuery('foodResolver', foodResolver);
  const { item } = props;
  if (item === undefined) return null;
  return <Content key={item?.id ?? 'new'} {...props} item={item} all={all} resolve={resolve} />;
}

function Content({
  item,
  defaultLocation = 'pantry',
  householdOn = false,
  onDismiss,
  onSave,
  onDelete,
  all,
  resolve,
}: Props & {
  item: InventoryRow | null;
  all: ReturnType<typeof listIngredients>;
  resolve: FoodResolver;
}) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language, unitLabel } = useRecipeFormat();
  const [name, setName] = useState(item?.name ?? '');
  const [ingredientId, setIngredientId] = useState<string | null>(item?.ingredientId ?? null);
  const [quantity, setQuantity] = useState(numberToInput(item?.quantity ?? null, language));
  const [unit, setUnit] = useState<string | null>(item?.unit ?? null);
  const [location, setLocation] = useState<StorageLocation>(item?.location ?? defaultLocation);
  const [expires, setExpires] = useState(item?.expiresOn ?? '');
  const [price, setPrice] = useState(
    item?.priceCents == null ? '' : numberToInput(item.priceCents / 100, language),
  );
  const [isHousehold, setIsHousehold] = useState(item?.kind === 'household');
  const [unitOpen, setUnitOpen] = useState(false);
  const [suggest, setSuggest] = useState(false);
  const [submitted, setSubmitted] = useState(false);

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
    onSave({
      name,
      ingredientId: isHousehold ? null : linkedId,
      quantity: parsed.value,
      unit: parsed.value === null ? null : unit,
      location,
      expiresOn: expires.trim() === '' ? null : expires.trim(),
      priceCents: priceCents ?? null,
      kind: isHousehold ? 'household' : 'food',
    });
  };

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title>{item ? t('dialog.editTitle') : t('dialog.addTitle')}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <StableTextInput
              mode="outlined"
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
                linkedId && !isHousehold ? <StableTextInput.Icon icon="link-variant" /> : undefined
              }
            />
            {nameBad ? <HelperText type="error">{t('dialog.name')}</HelperText> : null}
            {suggestions.length > 0 ? (
              <View style={[styles.suggestions, { borderColor: theme.colors.outlineVariant }]}>
                {suggestions.map((suggestion) => (
                  <List.Item
                    key={suggestion.id}
                    title={localizedName(suggestion.names, language)}
                    left={(props) => <List.Icon {...props} icon="link-variant" />}
                    testID={`pantry-suggestion-${suggestion.id}`}
                    onPress={() => {
                      setName(localizedName(suggestion.names, language));
                      setIngredientId(suggestion.id);
                      if (unit === null && suggestion.defaultUnit) setUnit(suggestion.defaultUnit);
                      setSuggest(false);
                    }}
                  />
                ))}
              </View>
            ) : null}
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

            <View style={styles.row}>
              <StableTextInput
                mode="outlined"
                label={t('dialog.quantity')}
                value={quantity}
                keyboardType="decimal-pad"
                error={!parsed.ok}
                style={styles.quantity}
                testID="pantry-quantity"
                onChangeText={setQuantity}
                onFocus={() => setSuggest(false)}
              />
              <Menu
                visible={unitOpen}
                onDismiss={() => setUnitOpen(false)}
                anchor={
                  <Button
                    mode="outlined"
                    icon="chevron-down"
                    onPress={() => setUnitOpen(true)}
                    testID="pantry-unit"
                  >
                    {unit ? unitLabel(unit, 2) : t('dialog.unit')}
                  </Button>
                }
              >
                <ScrollView style={styles.unitMenu} keyboardShouldPersistTaps="handled">
                  <Menu.Item
                    title={t('dialog.noUnit')}
                    onPress={() => {
                      setUnit(null);
                      setUnitOpen(false);
                    }}
                  />
                  {STOCK_UNITS.map((code) => (
                    <Menu.Item
                      key={code}
                      title={unitLabel(code, 2)}
                      leadingIcon={unit === code ? 'check' : undefined}
                      testID={`pantry-unit-${code}`}
                      onPress={() => {
                        setUnit(code);
                        setUnitOpen(false);
                      }}
                    />
                  ))}
                </ScrollView>
              </Menu>
            </View>

            <Text variant="labelMedium">{t('dialog.location')}</Text>
            <View style={styles.chips}>
              {STORAGE_LOCATIONS.map((place) => (
                <Chip
                  key={place}
                  selected={location === place}
                  onPress={() => setLocation(place)}
                  testID={`pantry-location-${place}`}
                >
                  {t(`locations.${place}`)}
                </Chip>
              ))}
            </View>

            <StableTextInput
              mode="outlined"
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
              mode="outlined"
              label={t('bought.price')}
              value={price}
              keyboardType="decimal-pad"
              error={priceBad}
              right={<StableTextInput.Affix text="€" />}
              testID="pantry-price"
              onChangeText={setPrice}
            />
            {priceBad ? <HelperText type="error">{t('bought.invalidPrice')}</HelperText> : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          {item && onDelete ? (
            <Button onPress={onDelete} testID="pantry-delete" textColor={theme.colors.error}>
              {t('dialog.delete')}
            </Button>
          ) : null}
          <Button onPress={onDismiss}>{t('dialog.cancel')}</Button>
          <Button onPress={save} testID="pantry-save">
            {t('dialog.save')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '90%' },
  scroll: { paddingHorizontal: 0 },
  content: { padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  quantity: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  suggestions: { borderWidth: StyleSheet.hairlineWidth, borderRadius: 8 },
  unitMenu: { maxHeight: 320 },
});
