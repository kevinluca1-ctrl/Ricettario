import { useState } from 'react';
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
  setShoppingChecked,
  updateInventoryItem,
  type InventoryRow,
} from '@/db/repositories/pantry';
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
              onToggle={(item) => setShoppingChecked(db, item.id, !item.checked)}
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
