import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router, Tabs } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, Share, StyleSheet, View } from 'react-native';
import { Button, FAB, Snackbar, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDb, useDbQuery } from '@/db/DatabaseProvider';
import { foodPlacer } from '@/db/repositories/ownFoods';
import {
  addHouseholdToShopping,
  addInventoryItem,
  addToShopping,
  listStock,
  listShoppingNow,
  markBought,
  moveInventory,
  moveCheckedToInventory,
  setShoppingChecked,
  updateInventoryItem,
  type InventoryRow,
  type ShoppingRow,
} from '@/db/repositories/pantry';
import { INGREDIENT_PARENTS } from '@/db/seed/parents';
import {
  addStore,
  lastUsedStoreId,
  listStores,
  listAisles,
  setAisle,
} from '@/db/repositories/prices';
import { foodResolver, learnSpelling } from '@/db/repositories/spellings';
import { GuideHint } from '@/features/guide/GuideHint';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useAiPaused, useGuideFact } from '@/features/guide/store';
import { HelpButton } from '@/features/help/HelpButton';
import { HomeSwitcher } from '@/features/pantry/components/HomeSwitcher';
import { PLACE_ICONS } from '@/features/pantry/placeIcons';
import { usePlaces } from '@/features/pantry/usePlaces';
import { exportLabels } from '@/features/export/labels';
import { shoppingToText } from '@/features/export/recipeText';
import { BoughtDialog, type BoughtAnswer } from '@/features/pantry/components/BoughtDialog';
import { InventoryDialog } from '@/features/pantry/components/InventoryDialog';
import { aisleFinder } from '@/features/pantry/aisles';
import { ShoppingListView } from '@/features/pantry/components/ShoppingListView';
import { StockList } from '@/features/pantry/components/StockList';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { requestTrash } from '@/features/trash/requestTrash';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import {
  FormScroll,
  ActionSheet,
  BottomBar,
  ChoiceSheet,
  Chip,
  EmptyState,
  SearchField,
  Segmented,
  SelectionBar,
  useSelection,
  type SheetAction,
} from '@/ui';

export default function PantryScreen() {
  const { t } = useTranslation('pantry');
  const { t: tc } = useTranslation();
  const { unitLabel } = useRecipeFormat();
  const theme = useTheme();
  const db = useDb();
  const { language } = useLanguage();
  const resolve = useCatalogQuery('foodResolver', foodResolver);
  const { askPriceOnCheck, householdItems, shoppingStoreId, setPreference } = usePreferences();
  const householdOn = householdItems === 'on';
  const [segment, setSegment] = useState<'stock' | 'shopping'>('stock');
  const [editing, setEditing] = useState<InventoryRow | null | undefined>(undefined);
  const [message, setMessage] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const places = usePlaces();
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [boughtId, setBoughtId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [moving, setMoving] = useState(false);
  const allItems = useDbQuery(listStock);
  const allShopping = useDbQuery(listShoppingNow);
  const stores = useDbQuery(listStores);
  const facts = useDbQuery(listAisles);
  const [pickingStore, setPickingStore] = useState(false);
  const shop = stores.find((store) => store.id === shoppingStoreId) ?? null;
  const aisleFor = aisleFinder(facts, shop?.id ?? null, (id) => INGREDIENT_PARENTS.get(id));
  // Household items count and show only while they are tracked.
  const items = householdOn ? allItems : allItems.filter((item) => item.kind === 'food');
  const shopping = householdOn ? allShopping : allShopping.filter((row) => row.kind === 'food');
  const bought: ShoppingRow | undefined = shopping.find((row) => row.id === boughtId);

  // In the shop the screen stays on while the list is open.
  useEffect(() => {
    if (segment !== 'shopping') return;
    void activateKeepAwakeAsync('shopping');
    return () => void deactivateKeepAwake('shopping');
  }, [segment]);

  // Only while the lists of all homes are shown together does a line say whose it is.
  const homeNameOf = (row: ShoppingRow) => {
    const owner = places.home === null && places.homes.find((home) => home.id === row.homeId);
    return owner ? places.homeName(owner) : null;
  };

  const today = new Date();
  const openCount = shopping.filter((row) => !row.checked).length;
  const doneCount = shopping.length - openCount;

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

  const listed = (segment === 'stock' ? items : shopping).map((row) => row.id);
  const selection = useSelection(listed);
  useGuideFact('shoppingOpen', segment === 'shopping');
  useGuideFact('menu', adding ? 'stock' : null);
  const aiPaused = useAiPaused();
  const chosenItems = items.filter((item) => selection.has(item.id));
  const chosenLines = shopping.filter((row) => selection.has(row.id));
  const amountOf = (row: { quantity: number | null; unit: string | null }) =>
    row.quantity === null
      ? null
      : `${formatAmount(row.quantity, row.unit, language)}${row.unit ? ` ${unitLabel(row.unit, row.quantity)}` : ''}`;
  const shareText = (rows: readonly { amount: string | null; name: string }[], title?: string) => {
    const labels = exportLabels(language, null);
    void Share.share({
      message: shoppingToText(rows, title ? { ...labels, shoppingTitle: title } : labels),
    });
    selection.clear();
  };
  const stockActions: SheetAction[] = [
    {
      key: 'move',
      icon: 'swap-horizontal',
      title: tc('select.move'),
      onPress: () => setMoving(true),
      testID: 'selection-move',
    },
    {
      key: 'list',
      icon: 'cart-plus',
      title: tc('select.toList'),
      onPress: () => {
        for (const item of chosenItems.filter((row) => row.kind === 'household'))
          addHouseholdToShopping(db, item.name);
        addToShopping(
          db,
          chosenItems
            .filter((row) => row.kind === 'food')
            .map((row) => ({
              ingredientId: row.ingredientId,
              name: row.name,
              quantity: null,
              unit: null,
            })),
        );
        setMessage(t('shopping.addedToList', { count: chosenItems.length }));
        selection.clear();
      },
      testID: 'selection-list',
    },
    {
      key: 'share',
      icon: 'share-variant-outline',
      title: tc('select.share'),
      onPress: () =>
        shareText(
          chosenItems.map((row) => ({ amount: amountOf(row), name: row.name })),
          t('segments.stock'),
        ),
      testID: 'selection-share',
    },
    {
      key: 'delete',
      icon: 'delete-outline',
      title: tc('select.delete'),
      destructive: true,
      onPress: () =>
        requestTrash({
          kind: 'stock',
          ids: selection.ids,
          name: chosenItems[0]?.name,
          onDone: selection.clear,
        }),
      testID: 'selection-delete',
    },
  ];
  const shoppingActions: SheetAction[] = [
    {
      key: 'tick',
      icon: 'check',
      title: tc('select.tick'),
      onPress: () => {
        for (const row of chosenLines.filter((line) => !line.checked)) markBought(db, row.id);
        selection.clear();
      },
      testID: 'selection-tick',
    },
    {
      key: 'share',
      icon: 'share-variant-outline',
      title: tc('select.share'),
      onPress: () =>
        shareText(chosenLines.map((row) => ({ amount: amountOf(row), name: row.name }))),
      testID: 'selection-share',
    },
    {
      key: 'delete',
      icon: 'delete-outline',
      title: tc('select.delete'),
      destructive: true,
      onPress: () =>
        requestTrash({
          kind: 'shopping',
          ids: selection.ids,
          name: chosenLines[0]?.name,
          onDone: selection.clear,
        }),
      testID: 'selection-delete',
    },
  ];

  const scan = (mode: 'stock' | 'shopping') =>
    router.push({ pathname: '/pantry/scan', params: { mode } });

  const openReceipt = () => router.push('/pantry/receipt');

  return (
    <View style={[styles.screen, { backgroundColor: theme.colors.background }]}>
      <Tabs.Screen
        options={{
          headerRight: () => <HelpButton topic={segment === 'stock' ? 'pantry' : 'shopping'} />,
        }}
      />
      <View style={styles.segments}>
        <HomeSwitcher
          from={places}
          onChange={() => {
            selection.clear();
            setPlaceId(null);
          }}
        />
        <GuideTarget at="shopping.open" shape="pill">
          <Segmented
            value={segment}
            onChange={(next) => {
              selection.clear();
              setSegment(next);
            }}
            options={[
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
        </GuideTarget>
      </View>
      <FormScroll contentContainerStyle={styles.content}>
        {segment === 'stock' ? (
          items.length === 0 ? (
            <EmptyState
              icon="fridge-outline"
              title={t('empty.stockTitle')}
              body={t('empty.stock')}
              testID="stock-empty"
            />
          ) : (
            <>
              <View style={styles.search}>
                <SearchField
                  placeholder={t('searchStock')}
                  value={query}
                  onChangeText={setQuery}
                  testID="stock-search"
                />
              </View>
              <ScrollView
                horizontal
                keyboardShouldPersistTaps="handled"
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                <Chip
                  selected={placeId === null}
                  onPress={() => setPlaceId(null)}
                  testID="stock-place-all"
                >
                  {t('allPlaces')}
                </Chip>
                {places.places.map((place) => (
                  <Chip
                    key={place.id}
                    icon={PLACE_ICONS[place.kind]}
                    selected={placeId === place.id}
                    onPress={() => setPlaceId(placeId === place.id ? null : place.id)}
                    testID={`stock-place-${places.keyOf(place)}`}
                  >
                    {places.placeName(place)}
                  </Chip>
                ))}
              </ScrollView>
              <StockList
                items={items}
                today={today}
                query={query}
                placeId={placeId}
                places={places}
                householdOn={householdOn}
                onEdit={setEditing}
                selection={selection}
              />
            </>
          )
        ) : (
          <>
            <ShoppingListView
              items={shopping}
              stores={stores}
              onToggle={toggle}
              store={shop}
              onPickStore={() => setPickingStore(true)}
              aisleFor={aisleFor}
              onOpen={(item) => setBoughtId(item.id)}
              householdOn={householdOn}
              homeNameOf={homeNameOf}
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
              onReceipt={openReceipt}
              onClearChecked={() =>
                requestTrash({
                  kind: 'shopping',
                  ids: shopping.filter((row) => row.checked).map((row) => row.id),
                })
              }
              selection={selection}
              onShare={(open) =>
                void Share.share({ message: shoppingToText(open, exportLabels(language, null)) })
              }
            />
            {shopping.length === 0 ? (
              <EmptyState
                icon="cart-outline"
                title={t('empty.shoppingTitle')}
                body={t('empty.shopping')}
                testID="shopping-empty"
              />
            ) : null}
          </>
        )}
      </FormScroll>
      {segment === 'shopping' && doneCount > 0 && !selection.active ? (
        <BottomBar aboveTabs>
          <Button
            mode="contained"
            icon="fridge-outline"
            style={styles.move}
            contentStyle={styles.moveContent}
            onPress={() => setMessage(t('shopping.moved', { count: moveCheckedToInventory(db) }))}
            testID="shopping-move"
          >
            {t('shopping.moveBought', { count: doneCount })}
          </Button>
        </BottomBar>
      ) : null}
      {segment === 'stock' && !selection.active ? (
        <GuideTarget at="pantry.add" shape="fab" style={styles.fab}>
          <FAB
            icon="plus"
            color={theme.colors.onPrimary}
            style={{ backgroundColor: theme.colors.primary }}
            onPress={() => setAdding(true)}
            accessibilityLabel={t('addMenu.title')}
            testID="stock-add-menu"
          />
        </GuideTarget>
      ) : null}
      <SelectionBar
        selection={selection}
        actions={segment === 'stock' ? stockActions : shoppingActions}
      />
      <ActionSheet
        visible={adding}
        onDismiss={() => setAdding(false)}
        title={t('addMenu.title')}
        hint={<GuideHint inset={spacing.md} at="pantry.type" />}
        groups={[
          [
            {
              key: 'type',
              icon: 'pencil-outline',
              title: t('addMenu.type'),
              description: t('addMenu.typeHint'),
              onPress: () => setEditing(null),
              testID: 'stock-add',
              wrap: (row) => (
                <GuideTarget at="pantry.type" shape="row">
                  {row}
                </GuideTarget>
              ),
            },
            {
              key: 'scan',
              icon: 'barcode-scan',
              title: t('scan.open'),
              description: t('addMenu.scanHint'),
              onPress: () => scan('stock'),
              testID: 'stock-scan',
            },
            ...(aiPaused
              ? []
              : [
                  {
                    key: 'dictate',
                    icon: 'microphone-outline',
                    title: t('dictate.title'),
                    description: t('addMenu.dictateHint'),
                    onPress: () => router.push('/pantry/dictate'),
                    testID: 'stock-dictate',
                  },
                  {
                    key: 'shelf',
                    icon: 'fridge-outline',
                    title: t('shelf.title'),
                    description: t('addMenu.shelfHint'),
                    onPress: () => router.push('/pantry/shelf'),
                    testID: 'stock-shelf',
                  },
                  {
                    key: 'receipt',
                    icon: 'receipt-text-outline',
                    title: t('receipt.title'),
                    description: t('addMenu.receiptHint'),
                    onPress: openReceipt,
                    testID: 'stock-receipt',
                  },
                ]),
          ],
        ]}
      />
      <InventoryDialog
        item={editing}
        defaultPlaceId={placeId}
        householdOn={householdOn}
        onDismiss={() => setEditing(undefined)}
        onSave={(typed, store) => {
          const storeId = store.newName ? addStore(db, store.newName) : store.storeId;
          const entered = { ...typed, storeId };
          // A food the list does not have becomes an ingredient of the user's own (ADR-0016).
          const input =
            entered.kind === 'household' || entered.ingredientId
              ? entered
              : { ...entered, ingredientId: foodPlacer(db, language)(entered.name) };
          if (editing) {
            // The user linked a name the app did not know: it knows it from now on.
            if (!editing.ingredientId && input.ingredientId && !resolve(editing.name)) {
              learnSpelling(db, editing.name, input.ingredientId);
            }
            updateInventoryItem(db, editing.id, input);
          } else addInventoryItem(db, input);
          setEditing(undefined);
        }}
        onDelete={() => {
          setEditing(undefined);
          if (editing) requestTrash({ kind: 'stock', ids: [editing.id], name: editing.name });
        }}
      />
      <BoughtDialog
        item={bought}
        stores={stores}
        lastStoreId={bought ? (shop?.id ?? lastUsedStoreId(db)) : null}
        aisle={
          bought?.ingredientId
            ? {
                value: aisleFor(bought),
                storeName: shop?.name ?? null,
                onChange: (aisle) =>
                  setAisle(db, shop?.id ?? null, bought.ingredientId ?? '', aisle),
              }
            : undefined
        }
        onCancel={() => setBoughtId(null)}
        onSave={saveBought}
        onUnbuy={() => {
          if (bought) setShoppingChecked(db, bought.id, false);
          setBoughtId(null);
        }}
      />
      <ChoiceSheet
        visible={moving}
        title={t('moveTo')}
        value=""
        options={places.homes
          .flatMap((home) => home.places)
          .map((place) => ({
            value: place.id,
            label: places.placeName(place, true),
            testID: `move-${places.keyOf(place)}`,
          }))}
        onChange={(where) => {
          if (where) moveInventory(db, selection.ids, where);
          selection.clear();
        }}
        onDismiss={() => setMoving(false)}
      />
      <ChoiceSheet
        visible={pickingStore}
        title={t('shopping.storeTitle')}
        value={shop?.id ?? ''}
        options={[
          { value: '', label: t('shopping.anyStore'), testID: 'shop-any' },
          ...stores.map((store) => ({
            value: store.id,
            label: store.name,
            testID: `shop-${store.id}`,
          })),
        ]}
        onChange={(id) => setPreference('shoppingStoreId', id)}
        onDismiss={() => setPickingStore(false)}
      />
      <Snackbar visible={message !== null} onDismiss={() => setMessage(null)} duration={3000}>
        {message ?? ''}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  segments: { paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: 12 },
  content: { paddingBottom: 104 },
  search: { paddingHorizontal: spacing.md },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: 12 },
  move: { flex: 1 },
  moveContent: { minHeight: 48 },
  fab: { position: 'absolute', right: spacing.md, bottom: spacing.md },
});
