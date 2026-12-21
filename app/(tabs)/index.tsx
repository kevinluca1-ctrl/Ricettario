import { router, Tabs } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { FlashList } from '@shopify/flash-list';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import {
  Button,
  Chip,
  FAB,
  Icon,
  IconButton,
  Searchbar,
  Snackbar,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDb, useDbQuery } from '@/db/DatabaseProvider';
import {
  countRecipes,
  listRecipeFacets,
  listRecipes,
  pickRandomRecipeId,
  type RecipeFilter,
} from '@/db/repositories/recipes';
import { listDietDefinitions } from '@/db/repositories/nutrition';
import { localizedName } from '@/db/repositories/ingredients';
import { PlacePickerDialog } from '@/features/atlas/components/PlacePicker';
import { NutritionFilterDialog } from '@/features/diets/NutritionFilterDialog';
import { EMPTY_FACT_FILTER, hasFactFilter, type FactFilter } from '@/features/diets/recipeFacts';
import { useLanguage } from '@/i18n/LanguageProvider';
import { useAtlas } from '@/features/atlas/useAtlas';
import { FilterMenu } from '@/features/recipes/components/FilterMenu';
import { RecipeCard } from '@/features/recipes/components/RecipeCard';
import { groupVariants } from '@/features/recipes/groupVariants';
import { useTerms } from '@/features/recipes/useTerms';
import { radius, spacing } from '@/theme';

type Filters = Omit<RecipeFilter, 'search' | 'dietIds' | 'ranges'>;

export default function RecipeListScreen() {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [filters, setFilters] = useState<Filters>({});
  const { label } = useTerms();
  const { language } = useLanguage();
  const { t: tAtlas } = useTranslation('atlas');
  const { placeName, themeName } = useAtlas();
  const [pickingPlace, setPickingPlace] = useState(false);
  const toOptions = (ids: string[]) =>
    ids
      .map((value) => ({ value, label: label(value) }))
      .sort((a, b) => a.label.localeCompare(b.label));

  // Diet and nutrition filters run in SQL on the facts stored at save time.
  const [factFilter, setFactFilter] = useState<FactFilter>(EMPTY_FACT_FILTER);
  const [editingRanges, setEditingRanges] = useState(false);
  const dietRules = useCatalogQuery('dietDefinitions', listDietDefinitions);
  const filter = useMemo(
    () => ({
      ...filters,
      search: deferredSearch,
      dietIds: factFilter.dietIds,
      ranges: factFilter.ranges,
    }),
    [filters, deferredSearch, factFilter],
  );
  const recipes = useDbQuery(useCallback((db) => listRecipes(db, filter), [filter]));
  const entries = useMemo(() => groupVariants(recipes), [recipes]);
  const { width } = useWindowDimensions();
  const columns = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const rangeCount = Object.keys(factFilter.ranges).length;
  const facets = useDbQuery(listRecipeFacets);
  const total = useDbQuery(countRecipes);
  const isEmptyArchive = total.originals + total.variants === 0;
  const hasFilters =
    Object.values(filters).some(Boolean) || search.trim() !== '' || hasFactFilter(factFilter);

  const setFilter = (key: keyof Filters) => (value: string | undefined) =>
    setFilters((current) => ({ ...current, [key]: value }));

  const db = useDb();
  const [randomEmpty, setRandomEmpty] = useState(false);
  const openRandom = () => {
    // The same filter as the list, so diet and nutrition filters count too.
    const id = pickRandomRecipeId(db, filter);
    if (id) router.push({ pathname: '/recipe/[id]', params: { id } });
    else setRandomEmpty(true);
  };

  return (
    <View style={styles.screen}>
      <Tabs.Screen
        options={{
          headerRight: () =>
            isEmptyArchive ? null : (
              <IconButton
                icon="dice-5-outline"
                accessibilityLabel={t('list.random')}
                onPress={openRandom}
                testID="random-recipe"
              />
            ),
        }}
      />
      {!isEmptyArchive ? (
        <View style={styles.header}>
          <Searchbar
            placeholder={t('list.search')}
            value={search}
            elevation={0}
            style={[styles.search, { backgroundColor: theme.colors.surfaceVariant }]}
            onChangeText={setSearch}
            testID="recipe-search"
          />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            <FilterMenu
              label={t('list.filters.cuisine')}
              options={toOptions(facets.cuisines)}
              value={filters.cuisine}
              onChange={setFilter('cuisine')}
            />
            <FilterMenu
              label={t('list.filters.course')}
              options={toOptions(facets.courses)}
              value={filters.course}
              onChange={setFilter('course')}
            />
            <FilterMenu
              label={t('list.filters.tag')}
              options={toOptions(facets.tags)}
              value={filters.tag}
              onChange={setFilter('tag')}
            />
            <Chip
              selected={!!filters.placeId}
              showSelectedOverlay
              icon={filters.placeId ? 'map-marker' : 'chevron-down'}
              onPress={() => setPickingPlace(true)}
              onClose={filters.placeId ? () => setFilter('placeId')(undefined) : undefined}
              testID="filter-origin"
            >
              {filters.placeId ? placeName(filters.placeId) : tAtlas('filters.origin')}
            </Chip>
            <FilterMenu
              label={tAtlas('filters.theme')}
              options={facets.themeIds
                .map((id) => ({ value: id, label: themeName(id) }))
                .sort((a, b) => a.label.localeCompare(b.label))}
              value={filters.themeId}
              onChange={setFilter('themeId')}
            />
            <FilterMenu
              label={t('list.filters.diet')}
              options={dietRules.map((rule) => ({
                value: rule.id,
                label: localizedName(rule.names, language),
              }))}
              value={factFilter.dietIds[0]}
              onChange={(dietId) =>
                setFactFilter((current) => ({ ...current, dietIds: dietId ? [dietId] : [] }))
              }
            />
            <Chip
              selected={rangeCount > 0}
              showSelectedOverlay
              icon={rangeCount > 0 ? 'scale-balance' : 'chevron-down'}
              onPress={() => setEditingRanges(true)}
              onClose={
                rangeCount > 0
                  ? () => setFactFilter((current) => ({ ...current, ranges: {} }))
                  : undefined
              }
              testID="filter-nutrition"
            >
              {rangeCount > 0
                ? t('list.filters.nutritionActive', { count: rangeCount })
                : t('list.filters.nutrition')}
            </Chip>
          </ScrollView>
        </View>
      ) : null}

      <FlashList
        key={columns}
        data={entries}
        numColumns={columns}
        keyExtractor={(item) => item.recipe.id}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          entries.length > 0 ? (
            <Text
              variant="labelMedium"
              style={[styles.count, { color: theme.colors.onSurfaceVariant }]}
              testID="recipe-count"
            >
              {t('list.count', { count: entries.length })}
            </Text>
          ) : null
        }
        renderItem={({ item }) => (
          <RecipeCard
            entry={item}
            onPress={() =>
              router.push({ pathname: '/recipe/[id]', params: { id: item.recipe.id } })
            }
          />
        )}
        ListEmptyComponent={
          isEmptyArchive ? (
            <View style={styles.empty}>
              <Icon
                source="book-open-page-variant-outline"
                size={56}
                color={theme.colors.primary}
              />
              <Text variant="titleMedium">{t('list.emptyTitle')}</Text>
              <Text
                variant="bodyMedium"
                style={[styles.emptyBody, { color: theme.colors.onSurfaceVariant }]}
              >
                {t('list.emptyBody')}
              </Text>
              <View style={styles.emptyActions}>
                <Button
                  mode="contained"
                  icon="plus"
                  onPress={() => router.push('/recipe/new')}
                  testID="empty-add"
                >
                  {t('list.add')}
                </Button>
                <Button
                  mode="outlined"
                  icon="link-variant"
                  onPress={() => router.push('/recipe/import')}
                  testID="empty-import"
                >
                  {t('list.import')}
                </Button>
              </View>
            </View>
          ) : (
            <View style={styles.empty}>
              <Text variant="bodyMedium">{t('list.noResults')}</Text>
              {hasFilters ? (
                <Button
                  onPress={() => {
                    setFilters({});
                    setFactFilter(EMPTY_FACT_FILTER);
                    setSearch('');
                  }}
                >
                  {t('list.filters.clear')}
                </Button>
              ) : null}
            </View>
          )
        }
      />

      {editingRanges ? (
        <NutritionFilterDialog
          ranges={factFilter.ranges}
          onDismiss={() => setEditingRanges(false)}
          onApply={(ranges) => {
            setFactFilter((current) => ({ ...current, ranges }));
            setEditingRanges(false);
          }}
        />
      ) : null}

      {pickingPlace ? (
        <PlacePickerDialog
          title={tAtlas('filters.origin')}
          initialPlaceId={filters.placeId}
          onSelect={(placeId) => setFilter('placeId')(placeId)}
          onDismiss={() => setPickingPlace(false)}
        />
      ) : null}

      <Snackbar visible={randomEmpty} onDismiss={() => setRandomEmpty(false)} duration={3000}>
        {t('list.randomEmpty')}
      </Snackbar>

      <FAB
        icon="link-variant"
        size="small"
        variant="secondary"
        style={styles.importFab}
        accessibilityLabel={t('list.import')}
        testID="import-recipe"
        onPress={() => router.push('/recipe/import')}
      />
      <FAB
        icon="plus"
        style={styles.fab}
        accessibilityLabel={t('list.add')}
        testID="add-recipe"
        onPress={() => router.push('/recipe/new')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.sm },
  search: { borderRadius: radius.lg },
  chips: { gap: spacing.sm, paddingBottom: spacing.xs },
  // FlashList positions the cards itself; each card has its own margin.
  list: { paddingHorizontal: spacing.sm, paddingBottom: 152 },
  count: { paddingHorizontal: spacing.sm, paddingVertical: spacing.sm },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  emptyBody: { textAlign: 'center' },
  emptyActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  fab: { position: 'absolute', right: spacing.md, bottom: spacing.md },
  // Centred above the 56 px add button.
  importFab: { position: 'absolute', right: spacing.md + 8, bottom: spacing.md + 56 + spacing.md },
});
