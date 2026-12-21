// "Note the price": a small optional sheet shown after an item is checked off. Skipping is
// the default and never blocks anything. The store is typed with suggestions; a name that
// matches no store becomes a new one ("Other...") and is on the pick list next time.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Dialog, HelperText, List, Menu, Portal, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import type { StoreRow } from '@/db/repositories/prices';
import { numberToInput, parseQuantity } from '@/features/recipes/format';
import { UNIT_GROUPS } from '@/features/recipes/units';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { baseUnitOf } from '@/features/prices/prices';
import { fold } from '@/features/search/text';
import { spacing } from '@/theme';

const PACK_UNITS = [...UNIT_GROUPS.weight, ...UNIT_GROUPS.volume, ...UNIT_GROUPS.pieces] as const;

export type PriceAnswer = {
  priceCents: number;
  packQuantity: number;
  packUnit: string;
  /** An existing store, or null with `newStoreName` for a typed one, or both null for none. */
  storeId: string | null;
  newStoreName: string | null;
};

type Props = {
  /** The item that was checked off; undefined hides the dialog. */
  item: { name: string; quantity: number | null; unit: string | null } | undefined;
  stores: readonly StoreRow[];
  lastStoreId: string | null;
  onSkip: () => void;
  onSave: (answer: PriceAnswer) => void;
};

export function PriceDialog(props: Props) {
  if (!props.item) return null;
  return <Content key={props.item.name} {...props} item={props.item} />;
}

function Content({
  item,
  stores,
  lastStoreId,
  onSkip,
  onSave,
}: Props & { item: NonNullable<Props['item']> }) {
  const { t } = useTranslation('pantry');
  const { language, unitLabel } = useRecipeFormat();
  const startUnit = item.unit && baseUnitOf(item.unit) ? item.unit : null;
  const [price, setPrice] = useState('');
  const [pack, setPack] = useState(startUnit ? numberToInput(item.quantity, language) : '');
  const [unit, setUnit] = useState<string | null>(startUnit);
  const [unitOpen, setUnitOpen] = useState(false);
  const [storeId, setStoreId] = useState<string | null>(lastStoreId);
  const [storeText, setStoreText] = useState(stores.find((s) => s.id === lastStoreId)?.name ?? '');
  const [typing, setTyping] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const parsedPrice = parseQuantity(price);
  const parsedPack = parseQuantity(pack);
  const valid =
    parsedPrice.ok &&
    parsedPrice.value !== null &&
    parsedPrice.value >= 0 &&
    parsedPack.ok &&
    parsedPack.value !== null &&
    parsedPack.value > 0 &&
    unit !== null;

  const needle = fold(storeText);
  const matches = typing
    ? stores.filter((store) => needle === '' || fold(store.name).includes(needle)).slice(0, 5)
    : [];
  const exact = stores.some((store) => fold(store.name) === needle);
  const offerNew = typing && storeText.trim() !== '' && !exact;

  const save = () => {
    setSubmitted(true);
    if (
      !valid ||
      !parsedPrice.ok ||
      !parsedPack.ok ||
      parsedPrice.value === null ||
      parsedPack.value === null ||
      !unit
    )
      return;
    const typedNew = storeId === null && storeText.trim() !== '';
    onSave({
      priceCents: Math.round(parsedPrice.value * 100),
      packQuantity: parsedPack.value,
      packUnit: unit,
      storeId: typedNew ? null : storeId,
      newStoreName: typedNew ? storeText.trim() : null,
    });
  };

  return (
    <Portal>
      <Dialog visible onDismiss={onSkip}>
        <Dialog.Title>{t('price.title')}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text variant="titleSmall">{item.name}</Text>
            <StableTextInput
              mode="outlined"
              label={t('price.amount')}
              value={price}
              keyboardType="decimal-pad"
              autoFocus
              testID="price-amount"
              onChangeText={setPrice}
            />
            <View style={styles.row}>
              <StableTextInput
                mode="outlined"
                label={t('price.pack')}
                value={pack}
                keyboardType="decimal-pad"
                style={styles.pack}
                testID="price-pack"
                onChangeText={setPack}
              />
              <Menu
                visible={unitOpen}
                onDismiss={() => setUnitOpen(false)}
                anchor={
                  <Button
                    mode="outlined"
                    icon="chevron-down"
                    onPress={() => setUnitOpen(true)}
                    testID="price-unit"
                  >
                    {unit ? unitLabel(unit, 2) : t('price.unit')}
                  </Button>
                }
              >
                <ScrollView style={styles.menu} keyboardShouldPersistTaps="handled">
                  {PACK_UNITS.map((code) => (
                    <Menu.Item
                      key={code}
                      title={unitLabel(code, 2)}
                      leadingIcon={unit === code ? 'check' : undefined}
                      testID={`price-unit-${code}`}
                      onPress={() => {
                        setUnit(code);
                        setUnitOpen(false);
                      }}
                    />
                  ))}
                </ScrollView>
              </Menu>
            </View>
            <StableTextInput
              mode="outlined"
              label={t('price.store')}
              value={storeText}
              testID="price-store"
              onChangeText={(text) => {
                setStoreText(text);
                setStoreId(null);
                setTyping(true);
              }}
            />
            <Text variant="bodySmall">{t('price.storeHint')}</Text>
            {matches.length === 0 && !typing ? (
              <View style={styles.chips}>
                {stores.slice(0, 6).map((store) => (
                  <Chip
                    key={store.id}
                    selected={storeId === store.id}
                    showSelectedOverlay
                    onPress={() => {
                      setStoreId(store.id);
                      setStoreText(store.name);
                    }}
                    testID={`price-store-chip-${store.id}`}
                  >
                    {store.name}
                  </Chip>
                ))}
              </View>
            ) : null}
            {matches.map((store) => (
              <List.Item
                key={store.id}
                title={store.name}
                left={(p) => <List.Icon {...p} icon="storefront-outline" />}
                testID={`price-store-option-${store.id}`}
                onPress={() => {
                  setStoreId(store.id);
                  setStoreText(store.name);
                  setTyping(false);
                }}
              />
            ))}
            {offerNew ? (
              <List.Item
                title={t('price.useNew', { name: storeText.trim() })}
                left={(p) => <List.Icon {...p} icon="plus" />}
                testID="price-store-new"
                onPress={() => setTyping(false)}
              />
            ) : null}
            {submitted && !valid ? (
              <HelperText type="error">{t('price.invalid')}</HelperText>
            ) : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onSkip} testID="price-skip">
            {t('price.skip')}
          </Button>
          <Button onPress={save} testID="price-save">
            {t('price.save')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingHorizontal: 0, maxHeight: 440 },
  content: { padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  pack: { flex: 1 },
  menu: { maxHeight: 320 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
