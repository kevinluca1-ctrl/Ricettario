import { router } from 'expo-router';
import { useCallback, useDeferredValue, useMemo, useState } from 'react';
import { FlatList, ScrollView, StyleSheet, View } from 'react-native';
import { Button, FAB, Searchbar, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import {
  countRecipes,
  listRecipeFacets,
  listRecipes,
  type RecipeFilter,
} from '@/db/repositories/recipes';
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
  const toOptions = (ids: string[]) =>
    ids
      .map((value) => ({ value, label: label(value) }))
      .sort((a, b) => a.label.localeCompare(b.label));

  const filter = useMemo(() => ({ ...filters, search: deferredSearch }), [filters, deferredSearch]);
  const recipes = useDbQuery(useCallback((db) => listRecipes(db, filter), [filter]));
  const facets = useDbQuery(listRecipeFacets);
  const total = useDbQuery(countRecipes);
  const isEmptyArchive = total.originals + total.variants === 0;
  const hasFilters = Object.values(filters).some(Boolean) || search.trim() !== '';

  const setFilter = (key: keyof Filters) => (value: string | undefined) =>
    setFilters((current) => ({ ...current, [key]: value }));

  return (
    <View style={styles.screen}>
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
