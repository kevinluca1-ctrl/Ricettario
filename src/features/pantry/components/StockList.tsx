// What is at home: a "use soon" card on top, then one card per place. Each row says how much,
// when it goes off (colour and words, not colour alone) and what it cost.
import { StyleSheet, View } from 'react-native';
import { Avatar, Surface, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { InventoryRow } from '@/db/repositories/pantry';
import { STORAGE_LOCATIONS, type StorageLocation } from '@/db/schema/types';
import { formatMoney } from '@/features/prices/prices';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { fold } from '@/features/search/text';
import { spacing } from '@/theme';

import { daysUntil } from '../stock';
import { HouseholdCard } from './HouseholdCard';

/** Items that expire within this many days (or already did) are listed on top. */
export const USE_SOON_DAYS = 7;

const HOUSEHOLD_ICON = 'spray-bottle';
const SOON_KEY = 'stock-soon';
const SOON_ICON = 'clock-alert-outline';

export const PLACE_ICONS: Record<StorageLocation, string> = {
  fridge: 'fridge-outline',
  freezer: 'snowflake',
  pantry: 'food-variant',
  spices: 'shaker-outline',
};

type Props = {
  items: readonly InventoryRow[];
  today: Date;
  /** Words typed in the search field; empty shows everything. */
  query?: string;
  /** Shows one place only; null shows all. */
  place?: StorageLocation | null;
  /** Household items (not food) are tracked: their section is shown. */
  householdOn?: boolean;
  onEdit: (item: InventoryRow) => void;
};

export function StockList({
  items,
  today,
  query = '',
  place = null,
  householdOn = false,
  onEdit,
}: Props) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language, unitLabel } = useRecipeFormat();

  const needle = fold(query);
  const matching = items.filter(
    (item) =>
      (needle === '' || fold(item.name).includes(needle)) && (!place || item.location === place),
  );
  const shown = matching.filter((item) => item.kind === 'food');
  const things = householdOn ? matching.filter((item) => item.kind === 'household') : [];
  const days = (item: InventoryRow) => daysUntil(item.expiresOn, today);
  const soon = shown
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
    const warn = d !== null && d >= 0 && d <= 2;
    const expiryColor = late
      ? theme.colors.error
      : warn
        ? theme.colors.tertiary
        : theme.colors.onSurfaceVariant;
    return (
      <TouchableRipple
        key={item.id}
        onPress={() => onEdit(item)}
        accessibilityRole="button"
        testID={`stock-${item.id}`}
      >
        <View style={styles.row}>
          <Avatar.Icon
            size={40}
            icon={item.kind === 'household' ? HOUSEHOLD_ICON : PLACE_ICONS[item.location]}
            style={{ backgroundColor: theme.colors.secondaryContainer }}
            color={theme.colors.onSecondaryContainer}
          />
          <View style={styles.text}>
            <Text variant="titleMedium" numberOfLines={1}>
              {item.name}
            </Text>
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {[amountOf(item), withPlace ? t(`locations.${item.location}`) : null]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <View style={styles.side}>
            {expiry ? (
              <Text variant="labelMedium" style={{ color: expiryColor }}>
                {expiry}
              </Text>
            ) : null}
            {item.priceCents !== null ? (
              <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('priceTag', { value: formatMoney(item.priceCents / 100, language) })}
              </Text>
            ) : null}
          </View>
        </View>
      </TouchableRipple>
    );
  };

  const card = (
    key: string,
    title: string,
    icon: string,
    rows: InventoryRow[],
    withPlace: boolean,
  ) => (
    <Surface key={key} style={styles.card} elevation={1} testID={key}>
      <View style={styles.cardHead}>
        <Avatar.Icon size={28} icon={icon} style={styles.headIcon} color={theme.colors.primary} />
        <Text variant="titleSmall">{title}</Text>
        <Text variant="labelMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {rows.length}
        </Text>
      </View>
      {rows.map((item) => row(item, withPlace))}
    </Surface>
  );

  const empty = shown.length === 0 && things.length === 0;
  return (
    <View>
      {soon.length > 0 ? card(SOON_KEY, t('expiring.title'), SOON_ICON, soon, true) : null}
      {STORAGE_LOCATIONS.map((where) => {
        const here = shown.filter((item) => item.location === where && !soon.includes(item));
        if (here.length === 0) return null;
        return card(
          `stock-section-${where}`,
          t(`locations.${where}`),
          PLACE_ICONS[where],
          here,
          false,
        );
      })}
      {things.length > 0 ? (
        <HouseholdCard title={t('household.title')} count={things.length} testID="stock-household">
          {things.map((item) => row(item, false))}
        </HouseholdCard>
      ) : null}
      {empty && items.length > 0 ? (
        <Text style={styles.none} testID="stock-no-match">
          {t('noMatch')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    borderRadius: 16,
    overflow: 'hidden',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    paddingBottom: spacing.xs,
  },
  headIcon: { backgroundColor: 'transparent' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minHeight: 64,
  },
  text: { flex: 1 },
  side: { alignItems: 'flex-end' },
  none: { textAlign: 'center', padding: spacing.lg, opacity: 0.7 },
});
