import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { deleteMyCollection } from '@/db/repositories/discover';
import { localizedName } from '@/db/repositories/ingredients';
import { getProfile } from '@/db/repositories/profile';
import { childrenOf } from '@/db/seed/parents';
import { useAtlas } from '@/features/atlas/useAtlas';
import { CUISINE_COUNTRY } from '@/features/discover/collections';
import { DishList } from '@/features/discover/components/DishList';
import { LearnCard } from '@/features/discover/components/LearnCard';
import { RecipeStrip } from '@/features/discover/components/RecipeStrip';
import { SeasonMonths } from '@/features/discover/components/SeasonMonths';
import { useCollectionChoices } from '@/features/discover/useCollectionChoices';
import { useCollections } from '@/features/discover/useCollections';
import { useDiscover, type DishItem, type RecipeItem } from '@/features/discover/useDiscover';
import { spacing } from '@/theme';
import { Card, ConfirmDialog, ListRow } from '@/ui';

/** One place of the atlas, one collection or one food: own recipes and dishes to discover. */
export default function DiscoverListScreen() {
  const { kind, id } = useLocalSearchParams<{ kind: string; id: string }>();
  const { t } = useTranslation('discover');
  const theme = useTheme();
  const { places, placePath } = useAtlas();
  const { language, recipeItems, dishItems, foodName, isOwn } = useDiscover();
  const muted = { color: theme.colors.onSurfaceVariant };

  const mutate = useDbMutation();
  const { cuisines } = useDbQuery(getProfile);
  const entries = useCollections(recipeItems, dishItems, cuisines);
  const { pinned, hidden, togglePin, toggleHidden, forget } = useCollectionChoices();
  const [deleting, setDeleting] = useState(false);
  const entry = kind === 'collection' ? entries.find(({ rule }) => rule.id === id) : undefined;

  const matches = useMemo(() => {
    const foods = [id, ...childrenOf(id)];
    return (item: RecipeItem | DishItem) => {
      if (kind === 'place') return item.match.placeIds.includes(id);
      if (kind === 'food') return item.match.ingredientIds.some((food) => foods.includes(food));
      return !!entry?.items.has('recipe' in item ? item.recipe.id : item.dish.id);
    };
  }, [kind, id, entry]);

  const recipes = recipeItems.filter(matches);
  const dishes = dishItems.filter((item) => matches(item) && !isOwn(item.dish));
  const place = kind === 'place' ? places.byId.get(id) : undefined;
  const collection = entry?.rule;
  const title = place
    ? localizedName(place.names, language)
    : collection
      ? localizedName(collection.names, language)
      : kind === 'food'
        ? foodName(id)
        : '';

  // A cuisine leads on to the regions of its country, as a place does to the places in it.
  const parent = kind === 'place' ? id : CUISINE_COUNTRY[id];
  const below = (parent ? (places.children.get(parent) ?? []) : []).map((child) => ({
    child,
    count: [...recipeItems, ...dishItems].filter((item) => item.match.placeIds.includes(child.id))
      .length,
  }));
  below.sort((a, b) => b.count - a.count);
  const shownBelow = collection ? below.filter(({ count }) => count > 0) : below;
  const parentPlace = parent ? places.byId.get(parent) : undefined;

  const regions =
    shownBelow.length > 0 ? (
      <View style={[styles.section, styles.padded]}>
        <Text variant="titleLarge">
          {t('list.below', {
            name: parentPlace ? localizedName(parentPlace.names, language) : title,
          })}
        </Text>
        <Card>
          {shownBelow.map(({ child, count }, index) => (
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
    ) : null;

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
      ) : collection?.tagId ? (
        <View style={styles.padded}>
          {/* Saved texts are kept under the name without its kind. */}
          <LearnCard subject="theme" refId={collection.tagId.replace(/^tag\./, '')} name={title} />
        </View>
      ) : null}
      {kind === 'food' ? (
        <View style={styles.padded}>
          <SeasonMonths foodId={id} />
        </View>
      ) : null}
      {collection ? (
        <View style={[styles.padded, styles.actions]}>
          <Button
            mode="outlined"
            icon={pinned.includes(id) ? 'pin' : 'pin-outline'}
            onPress={() => togglePin(id)}
            testID="collection-pin"
          >
            {t(pinned.includes(id) ? 'collections.unpin' : 'collections.pin')}
          </Button>
          {collection.group === 'mine' ? (
            <>
              <Button
                icon="pencil-outline"
                onPress={() => router.push({ pathname: '/discover/mine', params: { id } })}
                testID="collection-edit"
              >
                {t('mine.change')}
              </Button>
              <Button
                icon="delete-outline"
                textColor={theme.colors.error}
                onPress={() => setDeleting(true)}
                testID="collection-delete"
              >
                {t('mine.delete')}
              </Button>
            </>
          ) : (
            <Button
              icon={hidden.includes(id) ? 'eye-outline' : 'eye-off-outline'}
              onPress={() => toggleHidden(id)}
              testID="collection-hide"
            >
              {t(hidden.includes(id) ? 'collections.show' : 'collections.hide')}
            </Button>
          )}
        </View>
      ) : null}
      {/* A cuisine can hold seventy dishes: its regions would be out of sight below them. */}
      {collection ? regions : null}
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
      {collection ? null : regions}
      <ConfirmDialog
        visible={deleting}
        title={t('mine.deleteTitle', { name: title })}
        body={t('mine.deleteBody')}
        cancelLabel={t('learn.cancel')}
        confirmLabel={t('mine.delete')}
        destructive
        onCancel={() => setDeleting(false)}
        onConfirm={() => {
          setDeleting(false);
          forget(id);
          mutate((db) => deleteMyCollection(db, id));
          router.back();
        }}
        confirmTestID="collection-delete-yes"
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingVertical: spacing.sm, gap: 20, paddingBottom: spacing.xl },
  padded: { paddingHorizontal: spacing.md },
  section: { gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
