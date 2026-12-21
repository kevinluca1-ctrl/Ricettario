import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDb, useDbQuery } from '@/db/DatabaseProvider';
import { listIngredients, localizedName } from '@/db/repositories/ingredients';
import {
  deletePriceRecord,
  listPriceRecords,
  listStores,
  priceStatsByIngredient,
  updateStore,
} from '@/db/repositories/prices';
import { foodIcon } from '@/features/pantry/foodIcons';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { displayUnitPrice, formatMoney, unitPriceOf } from '@/features/prices/prices';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { CardGroup, EmptyState, ListRow, SwitchRow } from '@/ui';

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

  const record = (entry: ReturnType<typeof listPriceRecords>[number]) => {
    const unit = unitPriceOf(entry);
    return (
      <View key={entry.id} style={styles.record}>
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
          onPress={() => deletePriceRecord(db, entry.id)}
          testID={`prices-delete-${entry.id}`}
        />
      </View>
    );
  };

  return (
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
              {open === row.id ? listPriceRecords(db, row.id).map(record) : null}
            </View>
          ))}
        </CardGroup>
      )}
      <CardGroup title={t('prices.stores')}>
        {stores.map((store, index) => (
          <SwitchRow
            key={store.id}
            divider={index > 0}
            title={store.name}
            value={!store.isHidden}
            onChange={(shown) => updateStore(db, store.id, { isHidden: !shown })}
            testID={`prices-store-${store.id}`}
          />
        ))}
      </CardGroup>
      <Text variant="bodySmall" style={muted}>
        {t('prices.storesHint')}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl * 2 },
  record: { flexDirection: 'row', alignItems: 'center', paddingLeft: 54, paddingBottom: 4 },
  recordText: { flex: 1 },
});
