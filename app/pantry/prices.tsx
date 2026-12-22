import { Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDb, useDbQuery } from '@/db/DatabaseProvider';
import { listIngredients, localizedName } from '@/db/repositories/ingredients';
import {
  addStore,
  listPriceRecords,
  listStores,
  moveStore,
  priceStatsByIngredient,
  updateStore,
} from '@/db/repositories/prices';
import { foodIcon } from '@/features/pantry/foodIcons';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { PriceTrend } from '@/features/prices/components/PriceTrend';
import { StoreDialog } from '@/features/prices/components/StoreDialog';
import {
  displayUnitPrice,
  formatMoney,
  pricesByStore,
  priceTrend,
  unitPriceOf,
} from '@/features/prices/prices';
import { requestTrash } from '@/features/trash/requestTrash';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { CardGroup, EmptyState, ListRow, SelectionBar, useSelection } from '@/ui';

/** Every price noted so far, per food (latest, average, lowest, history) and the stores. */
export default function PricesScreen() {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const db = useDb();
  const { language } = useLanguage();
  const known = useCatalogQuery('ingredients', listIngredients);
  const stats = useDbQuery(priceStatsByIngredient);
  const stores = useDbQuery((d) => listStores(d, { includeHidden: true }));
  const { unitLabel } = useRecipeFormat();
  const [open, setOpen] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [addingStore, setAddingStore] = useState(false);
  const editingStore = stores.find((store) => store.id === editing);
  const muted = { color: theme.colors.onSurfaceVariant };

  const names = new Map(known.map((ingredient) => [ingredient.id, ingredient]));
  const rows = [...stats.entries()]
    .flatMap(([id, stat]) => {
      const ingredient = names.get(id);
      return ingredient ? [{ id, name: localizedName(ingredient.names, language), stat }] : [];
    })
    .sort((a, b) => a.name.localeCompare(b.name, language));
  const storeName = (id: string | null) => stores.find((store) => store.id === id)?.name ?? null;
  const perUnit = (price: NonNullable<ReturnType<typeof unitPriceOf>>) => {
    const shown = displayUnitPrice(price);
    return `${formatMoney(shown.value, language)} / ${shown.per}`;
  };

  // Prices and own shops can be selected; the shops that ship with the app stay.
  const shownPrices = open ? listPriceRecords(db, open) : [];
  const listed = [
    ...shownPrices.map((entry) => entry.id),
    ...stores.filter((store) => !store.isSeeded).map((store) => store.id),
  ];
  const selection = useSelection(listed);
  const binSelected = () =>
    requestTrash({
      kind: 'price',
      ids: shownPrices.map((entry) => entry.id).filter(selection.has),
      also: {
        kind: 'store',
        ids: stores.map((store) => store.id).filter(selection.has),
      },
      onDone: selection.clear,
    });

  const record = (food: string, entry: ReturnType<typeof listPriceRecords>[number]) => {
    const unit = unitPriceOf(entry);
    return (
      <Pressable
        key={entry.id}
        {...selection.row(entry.id, () => undefined)}
        accessibilityRole={selection.active ? 'checkbox' : undefined}
        accessibilityState={selection.active ? { checked: selection.has(entry.id) } : {}}
        style={[
          styles.record,
          selection.has(entry.id) && { backgroundColor: theme.colors.secondaryContainer },
        ]}
        testID={`prices-record-${entry.id}`}
      >
        <View style={styles.recordText}>
          <Text variant="bodyMedium">
            {formatMoney(entry.priceCents / 100, language)} ·{' '}
            {formatAmount(entry.packQuantity, entry.packUnit, language)}{' '}
            {unitLabel(entry.packUnit, entry.packQuantity)}
            {unit ? ` · ${perUnit(unit)}` : ''}
          </Text>
          <Text variant="bodySmall" style={muted}>
            {[new Date(entry.recordedAt).toLocaleDateString(language), storeName(entry.storeId)]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <IconButton
          icon="delete-outline"
          accessibilityLabel={t('prices.delete')}
          onPress={() =>
            requestTrash({
              kind: 'price',
              ids: [entry.id],
              name: `${food}, ${formatMoney(entry.priceCents / 100, language)}`,
            })
          }
          testID={`prices-delete-${entry.id}`}
        />
      </Pressable>
    );
  };

  const history = (id: string, name: string) => {
    const records = listPriceRecords(db, id);
    const shops = pricesByStore(records).filter((shop) => storeName(shop.storeId));
    return (
      <View testID={`prices-history-${id}`}>
        <PriceTrend
          points={priceTrend(records)}
          label={t('prices.trendLabel', { name })}
          format={(value) => formatMoney(value, language)}
          formatDate={(time) => new Date(time).toLocaleDateString(language)}
          testID={`prices-trend-${id}`}
        />
        {shops.length > 1 ? (
          <Text variant="bodySmall" style={[styles.shops, muted]} testID={`prices-shops-${id}`}>
            {t('prices.byStore', {
              list: shops
                .map((shop) => `${storeName(shop.storeId)} ${perUnit(shop.last)}`)
                .join(', '),
            })}
          </Text>
        ) : null}
        {records.map((entry) => record(name, entry))}
      </View>
    );
  };

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Stack.Screen options={{ title: t('prices.title') }} />
        {rows.length === 0 ? (
          <EmptyState
            icon="tag-multiple-outline"
            title={t('prices.emptyTitle')}
            body={t('prices.empty')}
            testID="prices-empty"
          />
        ) : (
          <CardGroup title={t('prices.foods')}>
            {rows.map((row, index) => (
              <View key={row.id} testID={`prices-row-${row.id}`}>
                <ListRow
                  divider={index > 0}
                  icon={foodIcon(names.get(row.id)?.category)}
                  title={row.name}
                  description={t('prices.summary', {
                    last: perUnit(row.stat.last),
                    lowest: perUnit(row.stat.lowest),
                    count: row.stat.count,
                  })}
                  expanded={open === row.id}
                  onPress={() => setOpen(open === row.id ? null : row.id)}
                  testID={`prices-toggle-${row.id}`}
                />
                {open === row.id ? history(row.id, row.name) : null}
              </View>
            ))}
          </CardGroup>
        )}
        <CardGroup title={t('prices.stores')}>
          {stores.map((store, index) => (
            <ListRow
              key={store.id}
              divider={index > 0}
              icon={store.isFavorite ? 'star' : 'storefront-outline'}
              title={store.name}
              description={t(`stores.kinds.${store.kind}`)}
              value={store.isHidden ? t('stores.hidden') : undefined}
              marked={selection.active && !store.isSeeded ? selection.has(store.id) : undefined}
              {...(store.isSeeded
                ? { onPress: () => setEditing(store.id) }
                : selection.row(store.id, () => setEditing(store.id)))}
              testID={`prices-store-${store.id}`}
            />
          ))}
          <ListRow
            divider={stores.length > 0}
            icon="plus"
            title={t('stores.add')}
            onPress={() => setAddingStore(true)}
            testID="store-add"
          />
        </CardGroup>
        <Text variant="bodySmall" style={muted}>
          {t('prices.storesHint')}
        </Text>
        {addingStore ? (
          <StoreDialog
            store={null}
            all={stores}
            onCancel={() => setAddingStore(false)}
            onSave={({ name, kind, isFavorite }) => {
              updateStore(db, addStore(db, name, kind), { isFavorite });
              setAddingStore(false);
            }}
          />
        ) : null}
        {editingStore ? (
          <StoreDialog
            key={editingStore.id}
            store={editingStore}
            all={stores}
            onCancel={() => setEditing(null)}
            onSave={(changes) => {
              updateStore(db, editingStore.id, changes);
              setEditing(null);
            }}
            onMove={(by) => moveStore(db, editingStore.id, by)}
            onDelete={() => {
              setEditing(null);
              requestTrash({ kind: 'store', ids: [editingStore.id], name: editingStore.name });
            }}
          />
        ) : null}
      </ScrollView>
      <SelectionBar
        selection={selection}
        actions={[
          {
            key: 'delete',
            icon: 'delete-outline',
            title: t('dialog.delete'),
            destructive: true,
            onPress: binSelected,
            testID: 'selection-delete',
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl * 2 },
  record: { flexDirection: 'row', alignItems: 'center', paddingLeft: 54, paddingBottom: 4 },
  shops: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  recordText: { flex: 1 },
});
