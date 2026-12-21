// What is at home: a "use soon" section on top, then one section per place.
import { StyleSheet, View } from 'react-native';
import { List, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { InventoryRow } from '@/db/repositories/pantry';
import { STORAGE_LOCATIONS } from '@/db/schema/types';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { spacing } from '@/theme';

import { daysUntil } from '../stock';

/** Items that expire within this many days (or already did) are listed on top. */
export const USE_SOON_DAYS = 7;

type Props = { items: readonly InventoryRow[]; today: Date; onEdit: (item: InventoryRow) => void };

export function StockList({ items, today, onEdit }: Props) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language, unitLabel } = useRecipeFormat();

  const days = (item: InventoryRow) => daysUntil(item.expiresOn, today);
  const soon = items
    .filter((item) => {
      const d = days(item);
      return d !== null && d <= USE_SOON_DAYS;
    })
    .sort((a, b) => (days(a) ?? 0) - (days(b) ?? 0));

  const amountOf = (item: InventoryRow) =>
    item.quantity === null
      ? t('someAmount')
      : `${formatAmount(item.quantity, item.unit, language)}${item.unit ? ` ${unitLabel(item.unit, item.quantity)}` : ''}`;

  const expiryText = (item: InventoryRow) => {
    const d = days(item);
    if (d === null) return null;
    if (d === 0) return t('expiring.today');
    return d > 0 ? t('expiring.inDays', { count: d }) : t('expiring.expired', { count: -d });
  };

  const row = (item: InventoryRow, withPlace: boolean) => {
    const expiry = expiryText(item);
    const d = days(item);
    const late = d !== null && d < 0;
    const description = [amountOf(item), withPlace ? t(`locations.${item.location}`) : null, expiry]
      .filter(Boolean)
      .join(' · ');
    return (
      <List.Item
        key={item.id}
        title={item.name}
        description={description}
        descriptionStyle={late ? { color: theme.colors.error } : undefined}
        onPress={() => onEdit(item)}
        testID={`stock-${item.id}`}
      />
    );
  };

  return (
    <View>
      {soon.length > 0 ? (
        <View testID="stock-soon">
          <Text variant="titleSmall" style={styles.heading}>
            {t('expiring.title')}
          </Text>
          {soon.map((item) => row(item, true))}
        </View>
      ) : null}
      {STORAGE_LOCATIONS.map((place) => {
        const here = items.filter((item) => item.location === place && !soon.includes(item));
        if (here.length === 0) return null;
        return (
          <View key={place} testID={`stock-section-${place}`}>
            <Text variant="titleSmall" style={styles.heading}>
              {t(`locations.${place}`)}
            </Text>
            {here.map((item) => row(item, false))}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
});
