import { router, Tabs } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Chip,
  FAB,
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
import { listAllNutritionInputs, listDietDefinitions } from '@/db/repositories/nutrition';
import { localizedName } from '@/db/repositories/ingredients';
import { PlacePickerDialog } from '@/features/atlas/components/PlacePicker';
import { NutritionFilterDialog } from '@/features/diets/NutritionFilterDialog';
import {
  EMPTY_FACT_FILTER,
  hasFactFilter,
  matchesFactFilter,
  recipeFacts,
  type FactFilter,
} from '@/features/diets/recipeFacts';
import { useLanguage } from '@/i18n/LanguageProvider';
import { useAtlas } from '@/features/atlas/useAtlas';
import { FilterMenu } from '@/features/recipes/components/FilterMenu';
import { RecipeListItem } from '@/features/recipes/components/RecipeListItem';
import { useTerms } from '@/features/recipes/useTerms';
import { spacing } from '@/theme';

type Filters = Omit<RecipeFilter, 'search'>;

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

  const filter = useMemo(() => ({ ...filters, search: deferredSearch }), [filters, deferredSearch]);
  const matching = useDbQuery(useCallback((db) => listRecipes(db, filter), [filter]));

  // Diet and nutrition filters are computed with the same engines as the recipe card.
  const [factFilter, setFactFilter] = useState<FactFilter>(EMPTY_FACT_FILTER);
  const [editingRanges, setEditingRanges] = useState(false);
  const dietRules = useCatalogQuery('dietDefinitions', listDietDefinitions);
  const allInputs = useDbQuery(listAllNutritionInputs);
  const factFilterActive = hasFactFilter(factFilter);
  const recipes = useMemo(() => {
    if (!factFilterActive) return matching;
    return matching.filter((recipe) => {
      const data = allInputs.get(recipe.id);
      return data
        ? matchesFactFilter(recipeFacts(data.inputs, data.servings, dietRules), factFilter)
        : false;
    });
  }, [matching, factFilterActive, factFilter, allInputs, dietRules]);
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
    // Pick among what is visible, so diet and nutrition filters count too.
    const id = factFilterActive
      ? recipes[Math.floor(Math.random() * recipes.length)]?.id
      : pickRandomRecipeId(db, filter);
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

      <FlatList
        data={recipes}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <RecipeListItem
            recipe={item}
            onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: item.id } })}
          />
        )}
        ListEmptyComponent={
          isEmptyArchive ? (
            <View style={styles.empty}>
              <Text variant="titleMedium">{t('list.emptyTitle')}</Text>
              <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('list.emptyBody')}
              </Text>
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
  chips: { gap: spacing.sm, paddingBottom: spacing.xs },
  list: { padding: spacing.md, gap: spacing.sm, paddingBottom: 96 },
  empty: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.xl },
  fab: { position: 'absolute', right: spacing.md, bottom: spacing.md },
});
