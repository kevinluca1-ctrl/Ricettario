// The answer to a scan: what the code is, which food it is, how much, what it cost, where it
// goes. Everything is prefilled from the code and editable; a code nobody knows is typed once
// and remembered. Saving never needs a price.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Chip,
  Dialog,
  HelperText,
  List,
  Portal,
  SegmentedButtons,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { useCatalogQuery } from '@/db/DatabaseProvider';
import { listIngredients, localizedName, matchIngredients } from '@/db/repositories/ingredients';
import type { ShoppingRow } from '@/db/repositories/pantry';
import type { StoreRow } from '@/db/repositories/prices';
import { STORAGE_LOCATIONS, type StorageLocation } from '@/db/schema/types';
import { displayGtin, parseGtin } from '@/features/barcode/gtin';
import { countryName, issuerOf } from '@/features/barcode/regions';
import type { ScanDraft } from '@/features/barcode/resolve';
import { displayUnitPrice, formatMoney, unitPriceOf } from '@/features/prices/prices';
import { numberToInput, parseQuantity } from '@/features/recipes/format';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';

import { defaultLocation } from '../aisles';
import { isoDateIn } from '../stock';
import { AmountFields } from './AmountFields';
import { parsePriceCents } from './BoughtDialog';
import { NO_STORE, StorePicker, type StoreChoice } from './StorePicker';

export type ScanAnswer = {
  name: string;
  ingredientId: string | null;
  quantity: number | null;
  unit: string | null;
  priceCents: number | null;
  store: StoreChoice;
  /** Into the stock, or tick off the matching line on the shopping list. */
  destination: 'stock' | 'list';
  location: StorageLocation;
  expiresOn: string | null;
};

type Props = {
  draft: ScanDraft | undefined;
  stores: readonly StoreRow[];
  lastStoreId: string | null;
  /** An open line on the list this product could tick off. */
  line: ShoppingRow | undefined;
  today: Date;
  onCancel: () => void;
  onSave: (answer: ScanAnswer) => void;
};

/** Days offered as "keeps for about". */
const KEEPS = [3, 7, 30, 180] as const;

export function ScanResultDialog(props: Props) {
  const all = useCatalogQuery('ingredients', listIngredients);
  if (!props.draft) return null;
  return <Content key={props.draft.code} {...props} draft={props.draft} all={all} />;
}

function Content({
  draft,
  stores,
  lastStoreId,
  line,
  today,
  onCancel,
  onSave,
  all,
}: Props & { draft: ScanDraft; all: ReturnType<typeof listIngredients> }) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language } = useLanguage();
  const guessed = all.find((ingredient) => ingredient.id === draft.ingredientId) ?? null;
  const lineFood = line?.ingredientId ?? null;
  const [name, setName] = useState(draft.name);
  const [ingredientId, setIngredientId] = useState<string | null>(draft.ingredientId ?? lineFood);
  const [foodText, setFoodText] = useState(guessed ? localizedName(guessed.names, language) : '');
  const [suggest, setSuggest] = useState(false);
  const [quantity, setQuantity] = useState(numberToInput(draft.quantity, language));
  const [unit, setUnit] = useState<string | null>(draft.unit);
  const [price, setPrice] = useState('');
  const [store, setStore] = useState<StoreChoice>(
    lastStoreId ? { storeId: lastStoreId, newName: null } : NO_STORE,
  );
  const [destination, setDestination] = useState<'stock' | 'list'>(line ? 'list' : 'stock');
  const linked = all.find((ingredient) => ingredient.id === ingredientId) ?? null;
  const [location, setLocation] = useState<StorageLocation>(
    defaultLocation(linked?.category ?? null),
  );
  const [expires, setExpires] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const parsedQuantity = parseQuantity(quantity);
  const quantityBad =
    !parsedQuantity.ok || (parsedQuantity.value !== null && parsedQuantity.value <= 0);
  const amount = parsedQuantity.ok ? parsedQuantity.value : null;
  const priceCents = parsePriceCents(price);
  const priceBad = priceCents === undefined;
  const nameBad = name.trim() === '';
  const dateBad = expires.trim() !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(expires.trim());

  const suggestions = suggest ? matchIngredients(all, foodText, language, 4) : [];
  const gtin = parseGtin(draft.code);
  const issuer = gtin ? issuerOf(gtin) : { kind: 'unknown' as const };
  const issuerText =
    issuer.kind === 'country'
      ? t('scan.issuedIn', {
          country: countryName(issuer.country, language),
        })
      : t(`scan.issuer.${issuer.kind}`);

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

  const save = () => {
    setSubmitted(true);
    if (nameBad || quantityBad || priceBad || dateBad) return;
    onSave({
      name: name.trim(),
      ingredientId,
      quantity: amount,
      unit: amount === null ? null : (unit ?? 'pc'),
      priceCents: priceCents ?? null,
      store,
      destination,
      location,
      expiresOn: expires.trim() === '' ? null : expires.trim(),
    });
  };

  return (
    <Portal>
      <Dialog visible onDismiss={onCancel} style={styles.dialog}>
        <Dialog.Title>
          {draft.source === 'none' ? t('scan.newProduct') : t('scan.found')}
        </Dialog.Title>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text
              variant="bodySmall"
              style={{ color: theme.colors.onSurfaceVariant }}
              testID="scan-code"
            >
              {gtin ? displayGtin(gtin) : draft.code} · {issuerText}
            </Text>
            {draft.offline ? (
              <HelperText type="info" testID="scan-offline">
                {t('scan.offline')}
              </HelperText>
            ) : draft.source === 'none' ? (
              <HelperText type="info">{t('scan.unknown')}</HelperText>
            ) : null}

            <StableTextInput
              mode="outlined"
              label={t('dialog.name')}
              value={name}
              error={submitted && nameBad}
              autoFocus={draft.source === 'none'}
              testID="scan-name"
              onChangeText={setName}
            />
            {draft.brand ? (
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {draft.brand}
              </Text>
            ) : null}

            <StableTextInput
              mode="outlined"
              label={t('scan.food')}
              value={foodText}
              testID="scan-food"
              onChangeText={(text) => {
                setFoodText(text);
                setIngredientId(null);
                setSuggest(true);
              }}
              right={ingredientId ? <StableTextInput.Icon icon="link-variant" /> : undefined}
            />
            {suggestions.map((suggestion) => (
              <List.Item
                key={suggestion.id}
                title={localizedName(suggestion.names, language)}
                left={(p) => <List.Icon {...p} icon="link-variant" />}
                testID={`scan-food-${suggestion.id}`}
                onPress={() => {
                  setFoodText(localizedName(suggestion.names, language));
                  setIngredientId(suggestion.id);
                  setLocation(defaultLocation(suggestion.category));
                  setSuggest(false);
                }}
              />
            ))}

            <AmountFields
              label={t('bought.quantity')}
              quantity={quantity}
              onQuantity={setQuantity}
              unit={unit}
              onUnit={setUnit}
              error={submitted && quantityBad}
              testID="scan"
            />
            <StableTextInput
              mode="outlined"
              label={t('bought.price')}
              value={price}
              keyboardType="decimal-pad"
              error={submitted && priceBad}
              right={<StableTextInput.Affix text="EUR" />}
              testID="scan-price"
              onChangeText={setPrice}
            />
            <HelperText type={submitted && priceBad ? 'error' : 'info'} testID="scan-unit-price">
              {submitted && priceBad
                ? t('bought.invalidPrice')
                : (unitPriceText ?? t('bought.priceHint'))}
            </HelperText>
            <StorePicker stores={stores} value={store} onChange={setStore} testID="scan-store" />

            {line ? (
              <SegmentedButtons
                value={destination}
                onValueChange={(value) => setDestination(value === 'list' ? 'list' : 'stock')}
                buttons={[
                  {
                    value: 'list',
                    label: t('scan.tickLine', { name: line.name }),
                    testID: 'scan-dest-list',
                  },
                  { value: 'stock', label: t('scan.addStock'), testID: 'scan-dest-stock' },
                ]}
              />
            ) : null}

            {destination === 'stock' ? (
              <>
                <Text variant="labelLarge">{t('dialog.location')}</Text>
                <View style={styles.chips}>
                  {STORAGE_LOCATIONS.map((place) => (
                    <Chip
                      key={place}
                      selected={location === place}
                      showSelectedOverlay
                      onPress={() => setLocation(place)}
                      testID={`scan-place-${place}`}
                    >
                      {t(`locations.${place}`)}
                    </Chip>
                  ))}
                </View>
                <Text variant="labelLarge">{t('scan.keeps')}</Text>
                <View style={styles.chips}>
                  {KEEPS.map((days) => (
                    <Chip
                      key={days}
                      selected={expires === isoDateIn(days, today)}
                      showSelectedOverlay
                      onPress={() =>
                        setExpires(expires === isoDateIn(days, today) ? '' : isoDateIn(days, today))
                      }
                      testID={`scan-keeps-${days}`}
                    >
                      {t('scan.keepsDays', { count: days })}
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
                  testID="scan-expires"
                  onChangeText={setExpires}
                />
                {dateBad ? <HelperText type="error">{t('dialog.invalidDate')}</HelperText> : null}
              </>
            ) : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onCancel} testID="scan-cancel">
            {t('dialog.cancel')}
          </Button>
          <Button mode="contained" onPress={save} testID="scan-save">
            {destination === 'list' ? t('scan.saveList') : t('scan.saveStock')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '94%' },
  scroll: { paddingHorizontal: 0 },
  content: { padding: spacing.md, gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
