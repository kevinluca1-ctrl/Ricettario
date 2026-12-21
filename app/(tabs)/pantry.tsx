import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { Chip, FAB, SegmentedButtons, Snackbar, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { useDb, useDbQuery } from '@/db/DatabaseProvider';
import {
  addHouseholdToShopping,
  addInventoryItem,
  addToShopping,
  clearCheckedShopping,
  deleteInventoryItem,
  listInventory,
  listShopping,
  markBought,
  moveCheckedToInventory,
  setShoppingChecked,
  updateInventoryItem,
  type InventoryRow,
  type ShoppingRow,
} from '@/db/repositories/pantry';
import { addStore, lastUsedStoreId, listStores } from '@/db/repositories/prices';
import { STORAGE_LOCATIONS, type StorageLocation } from '@/db/schema/types';
import { exportLabels } from '@/features/export/labels';
import { shoppingToText } from '@/features/export/recipeText';
import { BoughtDialog, type BoughtAnswer } from '@/features/pantry/components/BoughtDialog';
import { InventoryDialog } from '@/features/pantry/components/InventoryDialog';
import { ShoppingListView } from '@/features/pantry/components/ShoppingListView';
import { PLACE_ICONS, StockList, USE_SOON_DAYS } from '@/features/pantry/components/StockList';
import { daysUntil } from '@/features/pantry/stock';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';

export default function PantryScreen() {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const db = useDb();
  const { language } = useLanguage();
  const { askPriceOnCheck, householdItems } = usePreferences();
  const householdOn = householdItems === 'on';
  const [segment, setSegment] = useState<'stock' | 'shopping'>('stock');
  const [editing, setEditing] = useState<InventoryRow | null | undefined>(undefined);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState<StorageLocation | null>(null);
  const [boughtId, setBoughtId] = useState<string | null>(null);
  const items = useDbQuery(listInventory);
  const shopping = useDbQuery(listShopping);
  const stores = useDbQuery(listStores);
  const bought: ShoppingRow | undefined = shopping.find((row) => row.id === boughtId);

  // In the shop the screen stays on while the list is open.
  useEffect(() => {
    if (segment !== 'shopping') return;
    void activateKeepAwakeAsync('shopping');
    return () => void deactivateKeepAwake('shopping');
  }, [segment]);

  const today = new Date();
  const soonCount = items.filter((item) => {
    const d = daysUntil(item.expiresOn, today);
    return d !== null && d <= USE_SOON_DAYS;
  }).length;
  const openCount = shopping.filter((row) => !row.checked).length;

  const toggle = (item: ShoppingRow) => {
    if (item.checked) {
      setShoppingChecked(db, item.id, false);
      return;
    }
    // Ticked at once; the sheet for pack and price is optional and never blocks the tick.
    markBought(db, item.id);
    if (askPriceOnCheck) setBoughtId(item.id);
  };

  const saveBought = (answer: BoughtAnswer) => {
    if (bought) {
      const storeId = answer.store.newName
        ? addStore(db, answer.store.newName)
        : answer.store.storeId;
      markBought(db, bought.id, {
        quantity: answer.quantity,
        unit: answer.unit,
        priceCents: answer.priceCents,
        storeId,
      });
    }
    setBoughtId(null);
  };

  const scan = (mode: 'stock' | 'shopping') =>
    router.push({ pathname: '/pantry/scan', params: { mode } });

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <SegmentedButtons
        style={styles.segments}
        value={segment}
        onValueChange={(value) => setSegment(value === 'shopping' ? 'shopping' : 'stock')}
        buttons={[
          {
            value: 'stock',
            label: t('segments.stockCount', { count: items.length }),
            icon: 'fridge-outline',
            testID: 'segment-stock',
          },
          {
            value: 'shopping',
            label: t('segments.shoppingCount', { count: openCount }),
            icon: 'cart-outline',
            testID: 'segment-shopping',
          },
        ]}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {segment === 'stock' ? (
          items.length === 0 ? (
            <View style={styles.emptyBox} testID="stock-empty">
              <Text variant="titleMedium">{t('empty.stockTitle')}</Text>
              <Text style={styles.empty}>{t('empty.stock')}</Text>
            </View>
          ) : (
            <>
              <View style={styles.search}>
                <StableTextInput
                  mode="outlined"
                  label={t('searchStock')}
                  value={query}
                  onChangeText={setQuery}
                  left={<StableTextInput.Icon icon="magnify" />}
                  testID="stock-search"
                />
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.chips}
                >
                  <Chip
                    selected={place === null}
                    showSelectedOverlay
                    onPress={() => setPlace(null)}
                    testID="stock-place-all"
                  >
                    {t('allPlaces')}
                  </Chip>
                  {STORAGE_LOCATIONS.map((where) => (
                    <Chip
                      key={where}
                      icon={PLACE_ICONS[where]}
                      selected={place === where}
                      showSelectedOverlay
                      onPress={() => setPlace(place === where ? null : where)}
                      testID={`stock-place-${where}`}
                    >
                      {t(`locations.${where}`)}
                    </Chip>
                  ))}
                </ScrollView>
                {soonCount > 0 ? (
                  <Text
                    variant="bodyMedium"
                    style={{ color: theme.colors.tertiary }}
                    testID="stock-soon-count"
                  >
                    {t('expiring.summary', { count: soonCount })}
                  </Text>
                ) : null}
              </View>
              <StockList
                items={items}
                today={today}
                query={query}
                place={place}
                onEdit={setEditing}
              />
            </>
          )
        ) : (
          <>
            <ShoppingListView
              items={shopping}
              stores={stores}
              onToggle={toggle}
              onOpen={(item) => setBoughtId(item.id)}
              householdOn={householdOn}
              onAdd={(entry) =>
                entry.household
                  ? addHouseholdToShopping(db, entry.name)
                  : addToShopping(db, [
                      {
                        ingredientId: entry.ingredientId,
                        name: entry.name,
                        quantity: null,
                        unit: null,
                      },
                    ])
              }
              onScan={() => scan('shopping')}
              onMoveBought={() =>
                setMessage(t('shopping.moved', { count: moveCheckedToInventory(db) }))
              }
              onClearChecked={() => clearCheckedShopping(db)}
              onShare={(open) =>
                void Share.share({ message: shoppingToText(open, exportLabels(language, null)) })
              }
            />
            {shopping.length === 0 ? (
              <View style={styles.emptyBox} testID="shopping-empty">
                <Text variant="titleMedium">{t('empty.shoppingTitle')}</Text>
                <Text style={styles.empty}>{t('empty.shopping')}</Text>
              </View>
            ) : null}
          </>
        )}
      </ScrollView>
      {segment === 'shopping' ? (
        <View style={styles.fabs}>
          <FAB
            icon="receipt-text-outline"
            label={t('receipt.open')}
            variant="secondary"
            onPress={() => router.push('/pantry/receipt')}
            testID="shopping-receipt"
          />
        </View>
      ) : null}
      {segment === 'stock' ? (
        <View style={styles.fabs}>
          <FAB
            icon="receipt-text-outline"
            size="small"
            variant="secondary"
            onPress={() => router.push('/pantry/receipt')}
            accessibilityLabel={t('receipt.open')}
            testID="stock-receipt"
          />
          <FAB
            icon="barcode-scan"
            size="small"
            variant="secondary"
            onPress={() => scan('stock')}
            accessibilityLabel={t('scan.open')}
            testID="stock-scan"
          />
          <FAB icon="plus" label={t('add')} onPress={() => setEditing(null)} testID="stock-add" />
        </View>
      ) : null}
      <InventoryDialog
        item={editing}
        householdOn={householdOn}
        onDismiss={() => setEditing(undefined)}
        onSave={(input) => {
          if (editing) updateInventoryItem(db, editing.id, input);
          else addInventoryItem(db, input);
          setEditing(undefined);
        }}
        onDelete={() => {
          if (editing) deleteInventoryItem(db, editing.id);
          setEditing(undefined);
        }}
      />
      <BoughtDialog
        item={bought}
        stores={stores}
        lastStoreId={bought ? lastUsedStoreId(db) : null}
        onCancel={() => setBoughtId(null)}
        onSave={saveBought}
        onUnbuy={() => {
          if (bought) setShoppingChecked(db, bought.id, false);
          setBoughtId(null);
        }}
      />
      <Snackbar visible={message !== null} onDismiss={() => setMessage(null)} duration={3000}>
        {message ?? ''}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  segments: { margin: spacing.md },
  content: { paddingBottom: 120 },
  search: { paddingHorizontal: spacing.md, gap: spacing.sm },
  chips: { gap: spacing.sm, paddingVertical: spacing.xs },
  emptyBox: { padding: spacing.lg, alignItems: 'center', gap: spacing.sm },
  empty: { textAlign: 'center', opacity: 0.7 },
  fabs: {
    position: 'absolute',
    right: spacing.md,
    bottom: spacing.md,
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
});
