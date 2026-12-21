import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Divider, IconButton, List, Switch, Text, useTheme } from 'react-native-paper';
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
import { displayUnitPrice, formatMoney, unitPriceOf } from '@/features/prices/prices';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';

/** Every price noted so far, per food (latest, average, lowest, history) and the stores. */
export default function PricesScreen() {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const db = useDb();
  const { language } = useLanguage();
  const known = useCatalogQuery('ingredients', listIngredients);
  const stats = useDbQuery(priceStatsByIngredient);
  const stores = useDbQuery((d) => listStores(d, { includeHidden: true }));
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

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('prices.title') }} />
      <Text variant="titleMedium">{t('prices.foods')}</Text>
      {rows.length === 0 ? (
        <Text style={muted} testID="prices-empty">
          {t('prices.empty')}
        </Text>
      ) : null}
      {rows.map((row) => (
        <View key={row.id} testID={`prices-row-${row.id}`}>
          <List.Item
            title={row.name}
            description={t('prices.summary', {
              last: perUnit(row.stat.last),
              lowest: perUnit(row.stat.lowest),
              count: row.stat.count,
            })}
            onPress={() => setOpen(open === row.id ? null : row.id)}
            right={(props) => (
              <List.Icon {...props} icon={open === row.id ? 'chevron-up' : 'chevron-down'} />
            )}
            testID={`prices-toggle-${row.id}`}
          />
          {open === row.id
            ? listPriceRecords(db, row.id).map((record) => {
                const unit = unitPriceOf(record);
                return (
                  <View key={record.id} style={styles.record}>
                    <View style={styles.recordText}>
                      <Text variant="bodyMedium">
                        {formatMoney(record.priceCents / 100, language)} · {record.packQuantity}{' '}
                        {record.packUnit}
                        {unit ? ` · ${perUnit(unit)}` : ''}
                      </Text>
                      <Text variant="bodySmall" style={muted}>
                        {[
                          new Date(record.recordedAt).toLocaleDateString(language),
                          storeName(record.storeId),
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Text>
                    </View>
                    <IconButton
                      icon="delete-outline"
                      accessibilityLabel={t('prices.delete')}
                      onPress={() => deletePriceRecord(db, record.id)}
                      testID={`prices-delete-${record.id}`}
                    />
                  </View>
                );
              })
            : null}
          <Divider />
        </View>
      ))}
      <Text variant="titleMedium" style={styles.heading}>
        {t('prices.stores')}
      </Text>
      <Text variant="bodySmall" style={muted}>
        {t('prices.storesHint')}
      </Text>
      {stores.map((store) => (
        <List.Item
          key={store.id}
          title={store.name}
          right={() => (
            <Switch
              value={!store.isHidden}
              onValueChange={(shown) => updateStore(db, store.id, { isHidden: !shown })}
              testID={`prices-store-${store.id}`}
            />
          )}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.xs, paddingBottom: spacing.xl * 2 },
  heading: { marginTop: spacing.lg },
  record: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.lg },
  recordText: { flex: 1 },
});
