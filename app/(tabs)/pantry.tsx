import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { FAB, SegmentedButtons, Snackbar, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbQuery } from '@/db/DatabaseProvider';
import {
  addInventoryItem,
  addToShopping,
  clearCheckedShopping,
  deleteInventoryItem,
  listInventory,
  listShopping,
  moveCheckedToInventory,
  setShoppingBought,
  setShoppingChecked,
  updateInventoryItem,
  type InventoryRow,
  type ShoppingRow,
} from '@/db/repositories/pantry';
import { PriceDialog, type PriceAnswer } from '@/features/pantry/components/PriceDialog';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { addStore, lastUsedStoreId, listStores, recordPrice } from '@/db/repositories/prices';
import { InventoryDialog } from '@/features/pantry/components/InventoryDialog';
import { ShoppingListView } from '@/features/pantry/components/ShoppingListView';
import { StockList } from '@/features/pantry/components/StockList';
import { exportLabels } from '@/features/export/labels';
import { shoppingToText } from '@/features/export/recipeText';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';

export default function PantryScreen() {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const db = useDb();
  const { language } = useLanguage();
  const [segment, setSegment] = useState<'stock' | 'shopping'>('stock');
  const [editing, setEditing] = useState<InventoryRow | null | undefined>(undefined);
  const [message, setMessage] = useState<string | null>(null);
  const items = useDbQuery(listInventory);
  const shopping = useDbQuery(listShopping);
  const { askPriceOnCheck } = usePreferences();
  // In the shop the screen stays on while the list is open.
  useEffect(() => {
    if (segment !== 'shopping') return;
    void activateKeepAwakeAsync('shopping');
    return () => void deactivateKeepAwake('shopping');
  }, [segment]);
  const stores = useDbQuery(listStores);
  const [pricing, setPricing] = useState<ShoppingRow | undefined>(undefined);
  const toggle = (item: ShoppingRow) => {
    // The item is checked first; the price sheet is optional and never blocks it.
    setShoppingChecked(db, item.id, !item.checked);
    if (!item.checked && askPriceOnCheck) setPricing(item);
  };
  const savePrice = (answer: PriceAnswer) => {
    if (pricing) {
      const storeId = answer.newStoreName ? addStore(db, answer.newStoreName) : answer.storeId;
      setShoppingBought(db, pricing.id, answer.packQuantity, answer.packUnit);
      recordPrice(db, {
        ingredientId: pricing.ingredientId,
        name: pricing.name,
        storeId,
        priceCents: answer.priceCents,
        packQuantity: answer.packQuantity,
        packUnit: answer.packUnit,
      });
    }
    setPricing(undefined);
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <SegmentedButtons
        style={styles.segments}
        value={segment}
        onValueChange={(value) => setSegment(value === 'shopping' ? 'shopping' : 'stock')}
        buttons={[
          { value: 'stock', label: t('segments.stock'), testID: 'segment-stock' },
          { value: 'shopping', label: t('segments.shopping'), testID: 'segment-shopping' },
        ]}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {segment === 'stock' ? (
          items.length === 0 ? (
            <Text style={styles.empty} testID="stock-empty">
              {t('empty.stock')}
            </Text>
          ) : (
            <StockList items={items} today={new Date()} onEdit={setEditing} />
          )
        ) : (
          <>
            <ShoppingListView
              items={shopping}
              onToggle={toggle}
              onAdd={(name) =>
                addToShopping(db, [{ ingredientId: null, name, quantity: null, unit: null }])
              }
              onMoveBought={() =>
                setMessage(t('shopping.moved', { count: moveCheckedToInventory(db) }))
              }
              onClearChecked={() => clearCheckedShopping(db)}
              onShare={(open) =>
                void Share.share({ message: shoppingToText(open, exportLabels(language, null)) })
              }
            />
            {shopping.length === 0 ? (
              <Text style={styles.empty} testID="shopping-empty">
                {t('empty.shopping')}
              </Text>
            ) : null}
          </>
        )}
      </ScrollView>
      {segment === 'stock' ? (
        <FAB
          icon="plus"
          label={t('add')}
          style={styles.fab}
          onPress={() => setEditing(null)}
          testID="stock-add"
        />
      ) : null}
      <InventoryDialog
        item={editing}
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
      <PriceDialog
        item={pricing}
        stores={stores}
        lastStoreId={pricing ? lastUsedStoreId(db) : null}
        onSkip={() => setPricing(undefined)}
        onSave={savePrice}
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
  content: { paddingBottom: 96 },
  empty: { padding: spacing.lg, textAlign: 'center', opacity: 0.7 },
  fab: { position: 'absolute', right: spacing.md, bottom: spacing.md },
});
