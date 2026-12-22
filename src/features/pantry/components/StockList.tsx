// What is at home: a "use soon" card on top, then one card per place. Each row says how much,
// when it goes off (colour and words, not colour alone) and what it cost.
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery } from '@/db/DatabaseProvider';
import { listIngredients } from '@/db/repositories/ingredients';
import type { InventoryRow } from '@/db/repositories/pantry';
import { STORAGE_LOCATIONS, type StorageLocation } from '@/db/schema/types';
import { formatMoney } from '@/features/prices/prices';
import { formatAmount } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { fold } from '@/features/search/text';
import { radius, spacing } from '@/theme';
import { Card, type Selection } from '@/ui';

import { foodIcon, HOUSEHOLD_ICON } from '../foodIcons';
import { daysUntil } from '../stock';
import { HouseholdCard } from './HouseholdCard';

/** Items that expire within this many days (or already did) are listed on top. */
export const USE_SOON_DAYS = 7;

const SOON_KEY = 'stock-soon';
const SELECTED_ICON = 'check';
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
  householdOn: boolean;
  onEdit: (item: InventoryRow) => void;
  selection: Selection;
};

export function StockList({
  items,
  today,
  query = '',
  place = null,
  householdOn,
  onEdit,
  selection,
}: Props) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const { language, unitLabel } = useRecipeFormat();
  const foods = useCatalogQuery('ingredients', listIngredients);
  const categoryOf = useMemo(() => new Map(foods.map((food) => [food.id, food.category])), [foods]);
  const muted = theme.colors.onSurfaceVariant;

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
      ? null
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
    const expiryLook = late
      ? { backgroundColor: theme.colors.errorContainer, color: theme.colors.onErrorContainer }
      : warn
        ? {
            backgroundColor: theme.colors.tertiaryContainer,
            color: theme.colors.onTertiaryContainer,
          }
        : { backgroundColor: 'transparent', color: muted };
    const details = [
      amountOf(item) ?? t('someAmount'),
      withPlace ? t(`locations.${item.location}`) : null,
      item.priceCents !== null ? formatMoney(item.priceCents / 100, language) : null,
    ].filter(Boolean);
    return (
      <TouchableRipple
        key={item.id}
        {...selection.row(item.id, () => onEdit(item))}
        accessibilityRole={selection.active ? 'checkbox' : 'button'}
        accessibilityState={selection.active ? { checked: selection.has(item.id) } : {}}
        style={selection.has(item.id) && { backgroundColor: theme.colors.secondaryContainer }}
        testID={`stock-${item.id}`}
      >
        <View style={styles.row}>
          <View style={[styles.icon, { backgroundColor: theme.colors.surfaceVariant }]}>
            <Icon
              source={
                selection.has(item.id)
                  ? SELECTED_ICON
                  : item.kind === 'household'
                    ? HOUSEHOLD_ICON
                    : foodIcon(item.ingredientId ? categoryOf.get(item.ingredientId) : null)
              }
              size={20}
              color={muted}
            />
          </View>
          <View style={styles.text}>
            <Text variant="titleMedium" numberOfLines={2}>
              {item.name}
            </Text>
            <Text variant="bodyMedium" style={{ color: muted }}>
              {details.join(' · ')}
            </Text>
          </View>
          {expiry ? (
            <View style={[styles.expiry, { backgroundColor: expiryLook.backgroundColor }]}>
              <Text variant="labelMedium" style={{ color: expiryLook.color }}>
                {expiry}
              </Text>
            </View>
          ) : null}
        </View>
      </TouchableRipple>
    );
  };

  const section = (
    key: string,
    title: string,
    icon: string,
    rows: InventoryRow[],
    withPlace: boolean,
  ) => (
    <View key={key} style={styles.section} testID={key}>
      <View style={styles.head}>
        <Icon source={icon} size={18} color={theme.colors.primary} />
        <Text variant="titleSmall">{title}</Text>
        <Text variant="labelMedium" style={{ color: muted }}>
          {rows.length}
        </Text>
      </View>
      <Card>{rows.map((item) => row(item, withPlace))}</Card>
    </View>
  );

  const empty = shown.length === 0 && things.length === 0;
  return (
    <View style={styles.list}>
      {soon.length > 0 ? section(SOON_KEY, t('expiring.title'), SOON_ICON, soon, true) : null}
      {STORAGE_LOCATIONS.map((where) => {
        const here = shown.filter((item) => item.location === where && !soon.includes(item));
        if (here.length === 0) return null;
        return section(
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
        <Text style={[styles.none, { color: muted }]} testID="stock-no-match">
          {t('noMatch')}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: spacing.md, gap: 20, paddingTop: spacing.md },
  section: { gap: spacing.sm },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    minHeight: 60,
  },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  text: { flex: 1 },
  expiry: { borderRadius: radius.full, paddingHorizontal: 10, paddingVertical: 4 },
  none: { textAlign: 'center', padding: spacing.lg },
});
