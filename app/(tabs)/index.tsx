import { router, Tabs } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { FlashList } from '@shopify/flash-list';
import { ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Button, FAB, IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDb, useDbQuery } from '@/db/DatabaseProvider';
import { listPlaces } from '@/db/repositories/atlas';
import { listIngredients, localizedName } from '@/db/repositories/ingredients';
import {
  countRecipes,
  listRecipeFacets,
  listRecipes,
  setFavorite,
  type RecipeFilter,
} from '@/db/repositories/recipes';
import { DraftCards } from '@/features/drafts/components/DraftCards';
import { GuideCard } from '@/features/guide/GuideCard';
import { GuideTarget } from '@/features/guide/GuideTarget';
import type { StepId } from '@/features/guide/chapters';
import { beginChapter } from '@/features/guide/useGuideProgress';
import { HelpButton } from '@/features/help/HelpButton';
import { useTitleChoice } from '@/features/titles/useTitles';
import { listRecipeTexts } from '@/db/repositories/search';
import { listRecipeAllergens } from '@/db/repositories/discover';
import { useCookability } from '@/features/pantry/useCookability';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { listDietDefinitions } from '@/db/repositories/nutrition';
import { otherTagNames } from '@/db/seed/oldTags';
import { PlacePickerDialog } from '@/features/atlas/components/PlacePicker';
import { NutritionFilterDialog } from '@/features/diets/NutritionFilterDialog';
import { EMPTY_FACT_FILTER, hasFactFilter, type FactFilter } from '@/features/diets/recipeFacts';
import { useLanguage } from '@/i18n/LanguageProvider';
import { useAtlas } from '@/features/atlas/useAtlas';
import { FilterSheet } from '@/features/recipes/components/FilterSheet';
import { RecipeCard } from '@/features/recipes/components/RecipeCard';
import { RecipeRow } from '@/features/recipes/components/RecipeRow';
import { groupVariants } from '@/features/recipes/groupVariants';
import { VariantSheet } from '@/features/recipes/components/VariantSheet';
import { getVariantGroup } from '@/db/repositories/variants';
import { groupTags } from '@/features/recipes/tagGroups';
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
import { ShareCollectionSheet } from '@/features/export/components/ShareCollectionSheet';
import { addToShopping, listStock, missingForRecipes } from '@/db/repositories/pantry';
import { requestTrash } from '@/features/trash/requestTrash';
import { spacing } from '@/theme';
import {
  Chip,
  EmptyState,
  Message,
  SearchField,
  SelectionBar,
  type SheetAction,
  useSelection,
} from '@/ui';

type Filters = Omit<RecipeFilter, 'search' | 'dietIds' | 'ranges'>;

export default function RecipeListScreen() {
  const { t } = useTranslation('recipes');
  const { t: tc } = useTranslation();
  const db = useDb();
  const theme = useTheme();
  const [search, setSearch] = useState('');
  const deferredSearch = useDeferredValue(search);
  const [filters, setFilters] = useState<Filters>({});
  const { label } = useTerms();
  const { language } = useLanguage();
  const { t: tAtlas } = useTranslation('atlas');
  const { placeName } = useAtlas();
  const [pickingPlace, setPickingPlace] = useState(false);
  const toOptions = (ids: string[]) =>
    ids
      .map((value) => ({ value, label: label(value) }))
      .sort((a, b) => a.label.localeCompare(b.label));

  // Diet and nutrition filters run in SQL on the facts stored at save time.
  const [factFilter, setFactFilter] = useState<FactFilter>(EMPTY_FACT_FILTER);
  // The diet profile from Settings (F47) narrows the list until its chip is removed.
  const { dietProfile, avoidAllergens, recipeView, setPreference } = usePreferences();
  const [profileOff, setProfileOff] = useState(false);
  const profileOn = !profileOff && (dietProfile.length > 0 || avoidAllergens.length > 0);
  const allergens = useDbQuery(listRecipeAllergens);
  const [editingRanges, setEditingRanges] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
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
        ...new Set([
          ...(profileOn ? dietProfile : []),
          ...factFilter.dietIds,
          ...(intentDietKey ? intentDietKey.split('|') : []),
        ]),
      ],
      ranges: factFilter.ranges,
    }),
    [filters, intentCuisineId, intentCourseId, factFilter, intentDietKey, profileOn, dietProfile],
  );
  const choice = useTitleChoice();
  const recipes = useDbQuery(
    useCallback((db) => listRecipes(db, filter, choice), [filter, choice]),
  );
  const texts = useDbQuery(listRecipeTexts);
  // What is at home, for the "I have it all" chip and the sort by what is at home.
  const cook = useCookability();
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
    if (profileOn && avoidAllergens.length > 0) {
      list = list.filter(
        (recipe) => !avoidAllergens.some((allergen) => allergens.get(recipe.id)?.has(allergen)),
      );
    }
    if (rank) {
      const found = new Set(rank);
      list = list.filter((recipe) => found.has(recipe.id));
    }
    return sortRecipes(applyQuickFilter(list, effectiveQuick, cook), sortKey, rank, cook);
  }, [recipes, rank, effectiveQuick, sortKey, cook, profileOn, avoidAllergens, allergens]);
  const entries = useMemo(() => groupVariants(visible), [visible]);
  const listed = useMemo(() => entries.map((entry) => entry.recipe.id), [entries]);
  // The dish whose original and variants are listed in the sheet.
  const [variantsOf, setVariantsOf] = useState<string | null>(null);
  const variantGroup = useDbQuery(
    useCallback(
      (db) => (variantsOf ? getVariantGroup(db, variantsOf, choice) : []),
      [variantsOf, choice],
    ),
  );
  const selection = useSelection(listed);
  const [sharing, setSharing] = useState<readonly string[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const chosen = entries.filter((entry) => selection.has(entry.recipe.id));
  const allFavorites = chosen.every((entry) => entry.recipe.isFavorite);
  const addMissing = () => {
    const lines = missingForRecipes(db, selection.ids, listStock(db));
    addToShopping(db, lines);
    setMessage(
      lines.length > 0 ? t('list.addedMissing', { count: lines.length }) : t('list.nothingMissing'),
    );
    selection.clear();
  };
  const variantCount = chosen.reduce((sum, entry) => sum + entry.variantCount, 0);
  const actions: SheetAction[] = [
    {
      key: 'share',
      icon: 'share-variant-outline',
      title: tc('select.share'),
      onPress: () => setSharing(selection.ids),
      testID: 'selection-share',
    },
    {
      key: 'favorite',
      icon: allFavorites ? 'star-off-outline' : 'star-outline',
      title: allFavorites ? tc('select.unfavorite') : tc('select.favorite'),
      onPress: () => {
        setFavorite(db, selection.ids, !allFavorites);
        selection.clear();
      },
      testID: 'selection-favorite',
    },
    {
      key: 'list',
      icon: 'cart-plus',
      title: tc('select.toList'),
      onPress: addMissing,
      testID: 'selection-list',
    },
    {
      key: 'delete',
      icon: 'delete-outline',
      title: tc('select.delete'),
      destructive: true,
      onPress: () =>
        requestTrash({
          kind: 'recipe',
          ids: selection.ids,
          name: chosen[0]?.recipe.title,
          note:
            variantCount > 0 ? t('detail.deleteVariantsNote', { count: variantCount }) : undefined,
          onDone: selection.clear,
        }),
      testID: 'selection-delete',
    },
  ];
  const width = useWindowDimensions().width;
  const asList = recipeView === 'list';
  const columns = asList ? (width >= 600 ? 2 : 1) : width >= 900 ? 4 : width >= 600 ? 3 : 2;
  const rangeCount = Object.keys(factFilter.ranges).length;
  const facets = useDbQuery(listRecipeFacets);
  const total = useDbQuery(countRecipes);
  const isEmptyArchive = total.originals + total.variants === 0;
  const hasFilters =
    Object.values(filters).some(Boolean) ||
    search.trim() !== '' ||
    hasFactFilter(factFilter) ||
    profileOn ||
    hasQuickFilter(quick);

  const clearFilters = () => {
    setFilters({});
    setFactFilter(EMPTY_FACT_FILTER);
    setProfileOff(true);
    setQuick(NO_QUICK_FILTER);
    onSearchChange('');
  };

  const setFilter = (key: Exclude<keyof Filters, 'spiceLevel'>) => (value: string | undefined) =>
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
      ...terms
        .filter((term) => term.kind === 'tag' && !term.isHidden)
        .map((term) => ({
          id: term.id,
          kind: 'tag' as const,
          label: localizedName(term.names, language),
          names: [...names(term.names), ...otherTagNames(term.id)],
        })),
    ];
  }, [ingredientRows, placeRows, terms, language]);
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
      case 'tag':
        onSearchChange('');
        setFilter('tag')(target.id);
        break;
    }
  };

  const dietOptions = dietRules.map((rule) => ({
    value: rule.id,
    label: localizedName(rule.names, language),
  }));
  // Tags in use, in library order and under the names of their groups.
  const inUse = new Set(facets.tags);
  const tagOptions = groupTags(terms.filter((term) => inUse.has(term.id))).flatMap((group) =>
    group.tags.map((tag) => ({
      value: tag.id,
      label: label(tag.id),
      section: t(`tagGroups.${group.key}`),
    })),
  );
  const setDiet = (dietId: string | undefined) =>
    setFactFilter((current) => ({ ...current, dietIds: dietId ? [dietId] : [] }));
  const filterGroups = [
    {
      key: 'cuisine',
      label: t('list.filters.cuisine'),
      options: toOptions(facets.cuisines),
      value: filters.cuisine,
      onChange: setFilter('cuisine'),
    },
    {
      key: 'course',
      label: t('list.filters.course'),
      options: toOptions(facets.courses),
      value: filters.course,
      onChange: setFilter('course'),
    },
    {
      key: 'diet',
      label: t('list.filters.diet'),
      options: dietOptions,
      value: factFilter.dietIds[0],
      onChange: setDiet,
    },
    {
      key: 'spice',
      label: t('list.filters.spice'),
      options: facets.spiceLevels.map((level) => ({
        value: String(level),
        label: t('spice.short', { level, name: t(`spice.names.${level}`) }),
      })),
      value: filters.spiceLevel === undefined ? undefined : String(filters.spiceLevel),
      onChange: (value: string | undefined) =>
        setFilters((current) => ({
          ...current,
          spiceLevel: facets.spiceLevels.find((level) => String(level) === value),
        })),
    },
    {
      key: 'tag',
      label: t('list.filters.tag'),
      options: tagOptions,
      value: filters.tag,
      onChange: setFilter('tag'),
    },
  ];
  const nutritionLabel =
    rangeCount > 0
      ? t('list.filters.nutritionActive', { count: rangeCount })
      : t('list.filters.nutrition');
  // Chosen filters stay visible next to the button and can be removed one by one.
  const openFilters = () => setFiltersOpen(true);
  const activeFilters = [
    ...(profileOn
      ? [
          {
            key: 'profile',
            label: t('list.filters.profile'),
            onPress: openFilters,
            onClear: () => setProfileOff(true),
          },
        ]
      : []),
    ...filterGroups.flatMap((group) =>
      group.value
        ? [
            {
              key: group.key,
              label:
                group.options.find((option) => option.value === group.value)?.label ??
                label(group.value),
              onPress: openFilters,
              onClear: () => group.onChange(undefined),
            },
          ]
        : [],
    ),
    ...(filters.placeId
      ? [
          {
            key: 'origin',
            label: placeName(filters.placeId),
            onPress: () => setPickingPlace(true),
            onClear: () => setFilter('placeId')(undefined),
          },
        ]
      : []),
    ...(rangeCount > 0
      ? [
          {
            key: 'nutrition',
            label: nutritionLabel,
            onPress: () => setEditingRanges(true),
            onClear: () => setFactFilter((current) => ({ ...current, ranges: {} })),
          },
        ]
      : []),
  ];

  return (
    <View style={styles.screen}>
      <Tabs.Screen
        options={{
          headerRight: () => (
            <View style={styles.actions}>
              {isEmptyArchive ? null : (
                <IconButton
                  icon="dice-5-outline"
                  accessibilityLabel={t('list.random')}
                  onPress={openRandom}
                  testID="random-recipe"
                />
              )}
              <HelpButton topic="recipes" />
            </View>
          ),
        }}
      />
      {!isEmptyArchive ? (
        <View style={styles.header}>
          <View style={styles.padded}>
            <SearchField
              placeholder={t('list.search')}
              value={search}
              onChangeText={onSearchChange}
              testID="recipe-search"
            />
          </View>
          <IntentChips intents={intents} onRemove={removeIntent} />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            <Chip
              icon="tune-variant"
              selected={activeFilters.length > 0}
              onPress={() => setFiltersOpen(true)}
              testID="open-filters"
            >
              {activeFilters.length > 0
                ? t('list.filters.active', { count: activeFilters.length })
                : t('list.filters.title')}
            </Chip>
            {activeFilters.map((active) => (
              <Chip
                key={active.key}
                selected
                onPress={active.onPress}
                onClose={active.onClear}
                closeIconAccessibilityLabel={t('search.intent.remove', { label: active.label })}
                testID={`active-filter-${active.key}`}
              >
                {active.label}
              </Chip>
            ))}
            <SortMenu value={sortKey} searching={searching} onChange={setSort} />
            <Chip
              selected={quick.favorite}
              icon="star-outline"
              onPress={() => setQuick((current) => ({ ...current, favorite: !current.favorite }))}
              testID="quick-favorite"
            >
              {t('search.quick.favorite')}
            </Chip>
            <Chip
              selected={quick.maxMinutes !== null}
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
              icon="fridge-outline"
              onPress={() => setQuick((current) => ({ ...current, atHome: !current.atHome }))}
              testID="quick-athome"
            >
              {t('search.quick.atHome')}
            </Chip>
            <Chip
              selected={quick.photo}
              icon="image-outline"
              onPress={() => setQuick((current) => ({ ...current, photo: !current.photo }))}
              testID="quick-photo"
            >
              {t('search.quick.photo')}
            </Chip>
          </ScrollView>
        </View>
      ) : null}

      <FlashList
        key={`${recipeView}-${columns}`}
        data={entries}
        extraData={selection.ids}
        numColumns={columns}
        keyExtractor={(item) => item.recipe.id}
        // A row brings its own margin, so its photo stands below the title of the screen.
        contentContainerStyle={asList ? styles.rows : styles.list}
        ListHeaderComponent={
          <View style={asList ? styles.aboveRows : null}>
            {searching ? null : <GuideCard />}
            {searching ? null : <DraftCards style={styles.drafts} />}
            <AppResults results={appResults} onPick={pickAppResult} />
            {entries.length > 0 ? (
              <View style={styles.count}>
                <Text
                  variant="labelMedium"
                  style={[styles.flex, { color: theme.colors.onSurfaceVariant }]}
                  testID="recipe-count"
                >
                  {t('list.count', { count: entries.length })}
                </Text>
                <Button
                  compact
                  icon={asList ? 'view-grid-outline' : 'view-list-outline'}
                  onPress={() => setPreference('recipeView', asList ? 'photos' : 'list')}
                  testID="recipe-view"
                >
                  {t(asList ? 'list.asPhotos' : 'list.asList')}
                </Button>
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) => {
          const Entry = asList ? RecipeRow : RecipeCard;
          return (
            <Entry
              entry={item}
              row={selection.row(item.recipe.id, () =>
                router.push({ pathname: '/recipe/[id]', params: { id: item.recipe.id } }),
              )}
              marked={selection.active ? selection.has(item.recipe.id) : undefined}
              onVariants={() => setVariantsOf(item.recipe.id)}
            />
          );
        }}
        ListEmptyComponent={
          isEmptyArchive ? (
            <EmptyState
              icon="book-open-page-variant-outline"
              title={t('list.emptyTitle')}
              body={t('list.emptyBody')}
            >
              <Button
                mode="contained"
                icon="school-outline"
                onPress={() => beginChapter('recipe')}
                testID="empty-guide"
              >
                {t('list.showMe')}
              </Button>
              <Button
                mode="outlined"
                icon="plus"
                onPress={() => router.push('/recipe/import')}
                testID="empty-add"
              >
                {t('list.add')}
              </Button>
            </EmptyState>
          ) : (
            <EmptyState
              icon="magnify"
              title={t('list.noResults')}
              body={search.trim() !== '' ? t('search.hint') : undefined}
            >
              {hasFilters ? (
                <Button mode="contained-tonal" onPress={clearFilters}>
                  {t('list.filters.clear')}
                </Button>
              ) : null}
            </EmptyState>
          )
        }
      />

      <VariantSheet
        members={variantGroup}
        onOpen={(id) => router.push({ pathname: '/recipe/[id]', params: { id } })}
        onDismiss={() => setVariantsOf(null)}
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

      <Message
        text={randomEmpty ? t('list.randomEmpty') : null}
        onDismiss={() => setRandomEmpty(false)}
      />

      <FilterSheet
        visible={filtersOpen}
        groups={filterGroups}
        rows={[
          {
            key: 'origin',
            label: tAtlas('filters.origin'),
            icon: 'map-marker-outline',
            value: filters.placeId ? placeName(filters.placeId) : t('list.filters.choose'),
            onPress: () => {
              setFiltersOpen(false);
              setPickingPlace(true);
            },
            testID: 'filter-origin',
          },
          {
            key: 'nutrition',
            label: nutritionLabel,
            icon: 'scale-balance',
            value: t('list.filters.choose'),
            onPress: () => {
              setFiltersOpen(false);
              setEditingRanges(true);
            },
            testID: 'filter-nutrition',
          },
        ]}
        count={entries.length}
        onClear={activeFilters.length > 0 ? clearFilters : undefined}
        onDismiss={() => setFiltersOpen(false)}
      />

      <SelectionBar selection={selection} actions={actions} />
      <ShareCollectionSheet ids={sharing} onDismiss={() => setSharing(null)} />
      <Message text={message} onDismiss={() => setMessage(null)} />

      {selection.active ? null : (
        <GuideTarget at={PLUS_STEPS} shape="fab" style={styles.fab}>
          <FAB
            icon="plus"
            color={theme.colors.onPrimary}
            style={{ backgroundColor: theme.colors.primary }}
            accessibilityLabel={t('list.addTitle')}
            testID="add-menu"
            onPress={() => router.push('/recipe/import')}
          />
        </GuideTarget>
      )}
    </View>
  );
}

const PLUS_STEPS: readonly StepId[] = ['recipe.plus', 'aiDraft.plus', 'aiText.plus'];

const styles = StyleSheet.create({
  // As wide as the card of the first steps above it.
  drafts: { paddingHorizontal: spacing.xs, paddingBottom: spacing.sm },
  actions: { flexDirection: 'row' },
  screen: { flex: 1 },
  header: { paddingTop: spacing.xs, gap: 12, paddingBottom: spacing.xs },
  padded: { paddingHorizontal: spacing.md },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.md },
  // FlashList positions the cards itself; each card has its own margin.
  list: { paddingHorizontal: spacing.sm, paddingBottom: 96 },
  rows: { paddingBottom: 96 },
  aboveRows: { paddingHorizontal: spacing.sm },
  count: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.sm },
  flex: { flex: 1 },
  fab: { position: 'absolute', right: spacing.md, bottom: spacing.md },
});
