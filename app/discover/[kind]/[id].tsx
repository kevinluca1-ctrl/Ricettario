import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { localizedName } from '@/db/repositories/ingredients';
import { childrenOf } from '@/db/seed/parents';
import { useAtlas } from '@/features/atlas/useAtlas';
import { COLLECTIONS, inCollection, type Matchable } from '@/features/discover/collections';
import { DishList } from '@/features/discover/components/DishList';
import { LearnCard } from '@/features/discover/components/LearnCard';
import { RecipeStrip } from '@/features/discover/components/RecipeStrip';
import { useDiscover } from '@/features/discover/useDiscover';
import { spacing } from '@/theme';
import { Card, ListRow } from '@/ui';

/** One place of the atlas, one collection or one food: own recipes and dishes to discover. */
export default function DiscoverListScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  const { t } = useTranslation('discover');
  const theme = useTheme();
  const { places, placePath } = useAtlas();
  const { language, recipeItems, dishItems, foodName, isOwn } = useDiscover();
  const muted = { color: theme.colors.onSurfaceVariant };

  const matches = useMemo(() => {
    const rule = COLLECTIONS.find((item) => item.id === id);
    const foods = [id, ...childrenOf(id)];
    return (item: Matchable) => {
      if (kind === 'place') return item.placeIds.includes(id);
      if (kind === 'food') return item.ingredientIds.some((food) => foods.includes(food));
      return rule ? inCollection(rule, item) : false;
    };
  }, [kind, id]);

  const recipes = recipeItems.filter((item) => matches(item.match));
  const dishes = dishItems.filter((item) => matches(item.match) && !isOwn(item.dish));
  const place = kind === 'place' ? places.byId.get(id) : undefined;
  const collection = kind === 'collection' ? COLLECTIONS.find((item) => item.id === id) : undefined;
  const title = place
    ? localizedName(place.names, language)
    : collection
      ? localizedName(collection.names, language)
      : foodName(id);

  const below = (kind === 'place' ? (places.children.get(id) ?? []) : []).map((child) => ({
    child,
    count: [...recipeItems, ...dishItems].filter((item) => item.match.placeIds.includes(child.id))
      .length,
  }));
  below.sort((a, b) => b.count - a.count);

  return (
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title }} />
      {place?.parentId ? (
        <Text variant="bodyMedium" style={[styles.padded, muted]}>
          {placePath(id)}
        </Text>
      ) : null}
      {place ? (
        <View style={styles.padded}>
          <LearnCard subject="place" refId={id} name={title} context={placePath(id)} />
        </View>
      ) : collection?.themeId ? (
        <View style={styles.padded}>
          <LearnCard subject="theme" refId={collection.themeId} name={title} />
        </View>
      ) : null}
      {recipes.length > 0 ? (
        <View style={styles.section} testID="discover-own">
          <Text variant="titleLarge" style={styles.padded}>
            {t('list.own')}
          </Text>
          <RecipeStrip items={recipes.map(({ recipe }) => ({ recipe }))} />
        </View>
      ) : null}
      {dishes.length > 0 ? (
        <View style={[styles.section, styles.padded]}>
          <Text variant="titleLarge">{t('list.dishes')}</Text>
          <DishList dishes={dishes} limit={12} testID="discover-dishes" />
        </View>
      ) : null}
      {recipes.length === 0 && dishes.length === 0 ? (
        <Text style={[styles.padded, muted]} testID="discover-nothing">
          {t('list.nothing')}
        </Text>
      ) : null}
      {below.length > 0 ? (
        <View style={[styles.section, styles.padded]}>
          <Text variant="titleLarge">{t('list.below', { name: title })}</Text>
          <Card>
            {below.map(({ child, count }, index) => (
              <ListRow
                key={child.id}
                divider={index > 0}
                icon="map-marker-outline"
                title={localizedName(child.names, language)}
                description={
                  child.names.local && child.names.local !== localizedName(child.names, language)
                    ? child.names.local
                    : undefined
                }
                value={count > 0 ? String(count) : undefined}
                onPress={() =>
                  router.push({
                    pathname: '/discover/[kind]/[id]',
                    params: { kind: 'place', id: child.id },
                  })
                }
                testID={`atlas-${child.id}`}
              />
            ))}
          </Card>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: spacing.sm, gap: 20, paddingBottom: spacing.xl },
  padded: { paddingHorizontal: spacing.md },
  section: { gap: 12 },
});
