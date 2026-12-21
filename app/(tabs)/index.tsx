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
import { listPlaces, listThemes } from '@/db/repositories/atlas';
import { listIngredients, localizedName } from '@/db/repositories/ingredients';
import {
  countRecipes,
  listRecipeFacets,
  listRecipes,
  type RecipeFilter,
} from '@/db/repositories/recipes';
import { listRecipeTexts } from '@/db/repositories/search';
import {
  allRecipeNeedLines,
  ingredientFacts,
  listInventory,
  toStockItem,
} from '@/db/repositories/pantry';
import { cookability } from '@/features/pantry/stock';
import { listDietDefinitions } from '@/db/repositories/nutrition';
import { PlacePickerDialog } from '@/features/atlas/components/PlacePicker';
import { NutritionFilterDialog } from '@/features/diets/NutritionFilterDialog';
import { EMPTY_FACT_FILTER, hasFactFilter, type FactFilter } from '@/features/diets/recipeFacts';
import { useLanguage } from '@/i18n/LanguageProvider';
import { useAtlas } from '@/features/atlas/useAtlas';
import { FilterMenu } from '@/features/recipes/components/FilterMenu';
import { RecipeCard } from '@/features/recipes/components/RecipeCard';
import { groupVariants } from '@/features/recipes/groupVariants';
import { useTerms } from '@/features/recipes/useTerms';
import {
  searchApp,
  searchLibrary,
  type AppResult,
  type LibraryItem,
} from '@/features/search/appSearch';
import { AppResults } from '@/features/search/components/AppResults';
import { IntentChips } from '@/features/search/components/IntentChips';
import { SortMenu } from '@/features/search/components/SortMenu';
import { buildRecipeDoc, rankRecipes } from '@/features/search/recipeSearch';
import {
  applyQuickFilter,
  hasQuickFilter,
  NO_QUICK_FILTER,
  sortRecipes,
  type QuickFilter,
  type SortKey,
} from '@/features/search/sortRecipes';
import {
  intentKey,
  understandQuery,
  type QueryIntent,
  type Vocabulary,
  type VocabularyEntry,
} from '@/features/search/understandQuery';
import { radius, spacing } from '@/theme';

type Filters = Omit<RecipeFilter, 'search' | 'dietIds' | 'ranges'>;

export default function RecipeListScreen() {
  const db = useDb();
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
  const { terms } = useTerms();
  const [quick, setQuick] = useState<QuickFilter>(NO_QUICK_FILTER);
  const [sort, setSort] = useState<SortKey | null>(null);
  // Chips the user removed: their words are searched as plain text again.
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set());

  // What the typed text means: diets, cuisines, courses, time limits, favourites, photos.
  const vocabulary = useMemo<Vocabulary>(() => {
    const entries = (kind: 'cuisine' | 'course'): VocabularyEntry[] =>
      terms
        .filter((term) => term.kind === kind && !term.isHidden)
        .map((term) => ({
          id: term.id,
          label: localizedName(term.names, language),
          names: Object.values(term.names).filter((name): name is string => !!name),
        }));
    return {
      cuisines: entries('cuisine'),
      courses: entries('course'),
      diets: dietRules.map((rule) => ({
        id: rule.id,
        label: localizedName(rule.names, language),
        names: Object.values(rule.names).filter((name): name is string => !!name),
      })),
    };
  }, [terms, dietRules, language]);
  const understood = useMemo(
    () => understandQuery(deferredSearch, vocabulary, dismissed),
    [deferredSearch, vocabulary, dismissed],
  );
  const intents = understood.intents;
  const intentCuisine = intents.find((intent) => intent.kind === 'cuisine');
  const intentCourse = intents.find((intent) => intent.kind === 'course');
  const intentDietKey = intents
    .flatMap((intent) => (intent.kind === 'diet' ? [intent.id] : []))
    .join('|');
  const intentCuisineId = intentCuisine && 'id' in intentCuisine ? intentCuisine.id : undefined;
  const intentCourseId = intentCourse && 'id' in intentCourse ? intentCourse.id : undefined;
  const intentTime = intents.find((intent) => intent.kind === 'time');
  const effectiveQuick = useMemo<QuickFilter>(
    () => ({
      favorite: quick.favorite || intents.some((intent) => intent.kind === 'favorite'),
      photo: quick.photo || intents.some((intent) => intent.kind === 'photo'),
      atHome: quick.atHome,
      maxMinutes:
        intentTime && 'maxMinutes' in intentTime
          ? Math.min(intentTime.maxMinutes, quick.maxMinutes ?? Infinity)
          : quick.maxMinutes,
    }),
    [quick, intents, intentTime],
  );

  // Diets, cuisine, course and the nutrition ranges are filtered in SQL; the words are ranked
  // in memory (features/search) so typos, umlauts and other languages are found.
  const filter = useMemo<RecipeFilter>(
    () => ({
      ...filters,
      cuisine: intentCuisineId ?? filters.cuisine,
      course: intentCourseId ?? filters.course,
      dietIds: [
        ...new Set([...factFilter.dietIds, ...(intentDietKey ? intentDietKey.split('|') : [])]),
      ],
      ranges: factFilter.ranges,
    }),
    [filters, intentCuisineId, intentCourseId, factFilter, intentDietKey],
  );
  const recipes = useDbQuery(useCallback((db) => listRecipes(db, filter), [filter]));
  const texts = useDbQuery(listRecipeTexts);
  // What is at home, for the "I have it all" chip and the sort by what is at home.
  const needsByRecipe = useDbQuery(allRecipeNeedLines);
  const stockRows = useDbQuery(listInventory);
  const cook = useMemo(() => {
    const stock = stockRows.map(toStockItem);
    const facts = ingredientFacts(db);
    const map = new Map<string, { total: number; missing: number }>();
    for (const [id, lines] of needsByRecipe) {
      map.set(
        id,
        cookability(lines, stock, (key) => facts.get(key) ?? {}),
      );
    }
    return map;
  }, [db, needsByRecipe, stockRows]);
  const docs = useMemo(() => texts.map(buildRecipeDoc), [texts]);
  const rank = useMemo(
    () => (understood.rest ? rankRecipes(docs, understood.rest) : null),
    [docs, understood.rest],
  );
  const searching = rank !== null;
  const sortKey: SortKey =
    sort === null
      ? searching
        ? 'relevance'
        : 'favorites'
      : sort === 'relevance' && !searching
        ? 'favorites'
        : sort;
  const visible = useMemo(() => {
    let list = recipes;
    if (rank) {
      const found = new Set(rank);
      list = list.filter((recipe) => found.has(recipe.id));
    }
    return sortRecipes(applyQuickFilter(list, effectiveQuick, cook), sortKey, rank, cook);
  }, [recipes, rank, effectiveQuick, sortKey, cook]);
  const entries = useMemo(() => groupVariants(visible), [visible]);
  const width = useWindowDimensions().width;
  const columns = width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const rangeCount = Object.keys(factFilter.ranges).length;
  const facets = useDbQuery(listRecipeFacets);
  const total = useDbQuery(countRecipes);
  const isEmptyArchive = total.originals + total.variants === 0;
  const hasFilters =
    Object.values(filters).some(Boolean) ||
    search.trim() !== '' ||
    hasFactFilter(factFilter) ||
    hasQuickFilter(quick);

  const setFilter = (key: keyof Filters) => (value: string | undefined) =>
    setFilters((current) => ({ ...current, [key]: value }));
  const onSearchChange = (text: string) => {
    setSearch(text);
    if (text.trim() === '') setDismissed(new Set());
  };
  const removeIntent = (intent: QueryIntent) =>
    setDismissed((current) => new Set(current).add(intentKey(intent)));

  const [randomEmpty, setRandomEmpty] = useState(false);
  const openRandom = () => {
    // From what the list shows now, so every filter and the search count.
    const pick = visible[Math.floor(Math.random() * visible.length)];
    if (pick) router.push({ pathname: '/recipe/[id]', params: { id: pick.id } });
    else setRandomEmpty(true);
  };

  // Settings, actions and library entries that match the text.
  const ingredientRows = useCatalogQuery('ingredients', listIngredients);
  const placeRows = useCatalogQuery('places', listPlaces);
  const themeRows = useCatalogQuery('themes', listThemes);
  const libraryItems = useMemo<LibraryItem[]>(() => {
    const names = (n: Parameters<typeof localizedName>[0]) =>
      Object.values(n).filter((name): name is string => !!name);
    return [
      ...ingredientRows.map((row) => ({
        id: row.id,
        kind: 'ingredient' as const,
        label: localizedName(row.names, language),
        names: [...names(row.names), ...Object.values(row.synonyms).flatMap((list) => list ?? [])],
      })),
      ...placeRows.map((row) => ({
        id: row.id,
        kind: 'place' as const,
        label: localizedName(row.names, language),
        names: names(row.names),
      })),
      ...themeRows.map((row) => ({
        id: row.id,
        kind: 'theme' as const,
        label: localizedName(row.names, language),
        names: names(row.names),
      })),
    ];
  }, [ingredientRows, placeRows, themeRows, language]);
  const appResults = useMemo(
    () => [
      ...searchApp(deferredSearch, (id) => t(`search.entry.${id}` as 'search.entry.language')),
      ...searchLibrary(deferredSearch, libraryItems),
    ],
    [deferredSearch, libraryItems, t],
  );
  const pickAppResult = (result: AppResult) => {
    const target = result.target;
    switch (target.type) {
      case 'route':
        router.push(target.href);
        break;
      case 'random':
        openRandom();
        break;
      case 'nutritionFilter':
        setEditingRanges(true);
        break;
      case 'ingredient':
        onSearchChange(target.name);
        break;
      case 'place':
        onSearchChange('');
        setFilter('placeId')(target.id);
        break;
      case 'theme':
        onSearchChange('');
        setFilter('themeId')(target.id);
        break;
    }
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
            onChangeText={onSearchChange}
            testID="recipe-search"
          />
          <IntentChips intents={intents} onRemove={removeIntent} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            <SortMenu value={sortKey} searching={searching} onChange={setSort} />
            <Chip
              selected={quick.favorite}
              showSelectedOverlay
              icon="star-outline"
              onPress={() => setQuick((current) => ({ ...current, favorite: !current.favorite }))}
              testID="quick-favorite"
            >
              {t('search.quick.favorite')}
            </Chip>
            <Chip
              selected={quick.maxMinutes !== null}
              showSelectedOverlay
              icon="timer-outline"
              onPress={() =>
                setQuick((current) => ({
                  ...current,
                  maxMinutes: current.maxMinutes === null ? 30 : null,
                }))
              }
              testID="quick-fast"
            >
              {t('search.quick.fast')}
            </Chip>
            <Chip
              selected={quick.atHome}
              showSelectedOverlay
              icon="fridge-outline"
              onPress={() => setQuick((current) => ({ ...current, atHome: !current.atHome }))}
              testID="quick-athome"
            >
              {t('search.quick.atHome')}
            </Chip>
            <Chip
              selected={quick.photo}
              showSelectedOverlay
              icon="image-outline"
              onPress={() => setQuick((current) => ({ ...current, photo: !current.photo }))}
              testID="quick-photo"
            >
              {t('search.quick.photo')}
            </Chip>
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
          <>
            <AppResults results={appResults} onPick={pickAppResult} />
            {entries.length > 0 ? (
              <Text
                variant="labelMedium"
                style={[styles.count, { color: theme.colors.onSurfaceVariant }]}
                testID="recipe-count"
              >
                {t('list.count', { count: entries.length })}
              </Text>
            ) : null}
          </>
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
              {search.trim() !== '' ? (
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {t('search.hint')}
                </Text>
              ) : null}
              {hasFilters ? (
                <Button
                  onPress={() => {
                    setFilters({});
                    setFactFilter(EMPTY_FACT_FILTER);
                    setQuick(NO_QUICK_FILTER);
                    onSearchChange('');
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
