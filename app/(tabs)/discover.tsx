import { router } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Icon, Snackbar, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { localizedName } from '@/db/repositories/ingredients';
import { useDbQuery } from '@/db/DatabaseProvider';
import { getProfile } from '@/db/repositories/profile';
import { useAtlas } from '@/features/atlas/useAtlas';
import { collectionsFor, inCollection } from '@/features/discover/collections';
import { DishList } from '@/features/discover/components/DishList';
import { IdeasCard } from '@/features/discover/components/IdeasCard';
import { RecipeStrip } from '@/features/discover/components/RecipeStrip';
import { inSeason } from '@/features/discover/season';
import { dishesTonight, recipesTonight } from '@/features/discover/tonight';
import { useDiscover } from '@/features/discover/useDiscover';
import { foodIcon } from '@/features/pantry/foodIcons';
import { useCookability } from '@/features/pantry/useCookability';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { fromHome } from '@/features/profile/home';
import { radius, spacing } from '@/theme';
import { Card, Chip, ListRow, Section, Segmented } from '@/ui';

const COUNTRIES_SHOWN = 6;

/** Ideas from what is at home, the season, collections and the culinary atlas. */
export default function DiscoverScreen() {
  const { t } = useTranslation('discover');
  const { t: tr } = useTranslation('recipes');
  const theme = useTheme();
  const { places, placeName } = useAtlas();
  const profile = useDbQuery(getProfile);
  const { seasonCountry, dietProfile, avoidAllergens, setPreference } = usePreferences();
  const {
    language,
    recipeItems,
    dishItems,
    inventory,
    atHome,
    foodById,
    foodName,
    isOwn,
    rules,
    hasProfile,
  } = useDiscover();
  const cook = useCookability();
  const [allCountries, setAllCountries] = useState(false);
  const [nothing, setNothing] = useState(false);
  const muted = { color: theme.colors.onSurfaceVariant };
  const month = new Date().getMonth() + 1;

  const recipes = useMemo(() => recipeItems.map((item) => item.recipe), [recipeItems]);
  const liked = useCallback(
    ({ cuisine }: { cuisine: string | null }) =>
      cuisine !== null && profile.cuisines.includes(cuisine),
    [profile.cuisines],
  );
  const tonight = useMemo(
    () => recipesTonight(recipes, cook, { liked }).slice(0, 8),
    [recipes, cook, liked],
  );
  const newDishes = useMemo(
    () => dishItems.map((item) => item.dish).filter((dish) => !isOwn(dish)),
    [dishItems, isOwn],
  );
  const ideas = useMemo(
    () => dishesTonight(newDishes, atHome, liked).slice(0, 5),
    [newDishes, atHome, liked],
  );
  const home = useMemo(
    () =>
      fromHome(
        profile,
        places.children.get(null) ?? [],
        recipeItems,
        dishItems.filter((item) => !isOwn(item.dish)),
      ),
    [profile, places, recipeItems, dishItems, isOwn],
  );
  const season = inSeason(seasonCountry, month);
  const collections = useMemo(
    () =>
      collectionsFor(month)
        .map((rule) => ({
          rule,
          count: [...recipeItems, ...dishItems].filter((item) => inCollection(rule, item.match))
            .length,
        }))
        .filter((entry) => entry.count > 0),
    [month, recipeItems, dishItems],
  );
  const countries = useMemo(() => {
    const items = [...recipeItems, ...dishItems];
    return (places.children.get(null) ?? [])
      .map((place) => ({
        place,
        count: items.filter((item) => item.match.placeIds.includes(place.id)).length,
      }))
      .filter((entry) => entry.count > 0)
      .sort((a, b) => b.count - a.count);
  }, [places, recipeItems, dishItems]);

  const random = (from: 'own' | 'new') => {
    const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
    if (from === 'own') {
      const recipe = pick(recipes);
      if (recipe) router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } });
      else setNothing(true);
      return;
    }
    const dish = pick(newDishes);
    if (dish) router.push({ pathname: '/discover/dish/[id]', params: { id: dish.id } });
    else setNothing(true);
  };

  const stockNames = [
    ...new Set(
      inventory
        .filter((item) => item.kind === 'food')
        .map((item) => (item.ingredientId ? foodName(item.ingredientId) : item.name)),
    ),
  ];

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        {hasProfile ? (
          <View style={styles.profile}>
            <Chip
              icon="food-apple-outline"
              selected
              onPress={() => router.push('/settings')}
              testID="discover-profile"
            >
              {t('profile.active')}
            </Chip>
          </View>
        ) : null}

        <Section title={t('tonight.title')} testID="discover-tonight">
          {tonight.length === 0 && ideas.length === 0 ? (
            <Text style={muted}>{t('tonight.empty')}</Text>
          ) : null}
        </Section>
        {tonight.length > 0 ? (
          <View style={styles.strip}>
            <RecipeStrip
              testID="tonight-recipes"
              items={tonight.map(({ recipe, missing }) => ({
                recipe,
                note:
                  missing === 0 ? t('tonight.allHome') : t('tonight.missing', { count: missing }),
              }))}
            />
          </View>
        ) : null}
        <View style={styles.block}>
          {ideas.length > 0 ? (
            <DishList
              testID="tonight-dishes"
              dishes={ideas.map((idea) => ({
                dish: idea.dish,
                note:
                  idea.missing.length === 0
                    ? t('tonight.keysHome')
                    : t('tonight.missingList', { list: idea.missing.map(foodName).join(', ') }),
              }))}
            />
          ) : null}
          <IdeasCard
            foods={stockNames}
            known={recipes.map((recipe) => recipe.title)}
            diets={rules
              .filter((rule) => dietProfile.includes(rule.id))
              .map((rule) => localizedName(rule.names, language))}
            without={avoidAllergens.map((allergen) => tr(`diets.allergens.${allergen}`))}
          />
          <View style={styles.buttons}>
            <Button
              mode="outlined"
              icon="dice-5-outline"
              style={styles.half}
              onPress={() => random('own')}
              testID="random-own"
            >
              {t('random.own')}
            </Button>
            <Button
              mode="outlined"
              icon="compass-outline"
              style={styles.half}
              onPress={() => random('new')}
              testID="random-new"
            >
              {t('random.new')}
            </Button>
          </View>
        </View>

        {home ? (
          <>
            <Section
              title={t('home.title', { place: placeName(home.placeId) })}
              testID="discover-home"
            />
            {home.recipes.length > 0 ? (
              <View style={styles.strip}>
                <RecipeStrip
                  testID="home-recipes"
                  items={home.recipes.slice(0, 8).map(({ recipe }) => ({ recipe }))}
                />
              </View>
            ) : null}
            <View style={styles.block}>
              {home.dishes.length > 0 ? (
                <DishList testID="home-dishes" dishes={home.dishes} limit={3} />
              ) : null}
            </View>
          </>
        ) : null}

        <Section title={t('season.title')} testID="discover-season">
          <Segmented
            value={seasonCountry}
            onChange={(country) => setPreference('seasonCountry', country)}
            options={[
              { value: 'de', label: t('season.de'), testID: 'season-de' },
              { value: 'it', label: t('season.it'), testID: 'season-it' },
            ]}
          />
          <View style={styles.chips}>
            {season.map((food) => (
              <Chip
                key={food.ingredientId}
                icon={foodIcon(foodById.get(food.ingredientId)?.category)}
                onPress={() =>
                  router.push({
                    pathname: '/discover/[kind]/[id]',
                    params: { kind: 'food', id: food.ingredientId },
                  })
                }
                testID={`season-${food.ingredientId}`}
              >
                {food.isLast
                  ? t('season.last', { name: foodName(food.ingredientId) })
                  : foodName(food.ingredientId)}
              </Chip>
            ))}
          </View>
          <Text variant="bodySmall" style={muted}>
            {t('season.note')}
          </Text>
        </Section>

        <Section title={t('collections.title')} testID="discover-collections">
          <View style={styles.tiles}>
            {collections.map(({ rule, count }) => (
              <Pressable
                key={rule.id}
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: '/discover/[kind]/[id]',
                    params: { kind: 'collection', id: rule.id },
                  })
                }
                style={[styles.tile, { backgroundColor: theme.colors.primaryContainer }]}
                testID={`collection-${rule.id}`}
              >
                <Icon source={rule.icon} size={26} color={theme.colors.onPrimaryContainer} />
                <View>
                  <Text variant="titleSmall" style={{ color: theme.colors.onPrimaryContainer }}>
                    {localizedName(rule.names, language)}
                  </Text>
                  <Text variant="bodySmall" style={{ color: theme.colors.onPrimaryContainer }}>
                    {t('dishCount', { count })}
                  </Text>
                </View>
              </Pressable>
            ))}
          </View>
        </Section>

        <Section title={t('atlas.title')} testID="discover-atlas">
          <Card>
            {(allCountries ? countries : countries.slice(0, COUNTRIES_SHOWN)).map(
              ({ place, count }, index) => (
                <ListRow
                  key={place.id}
                  divider={index > 0}
                  icon="map-marker-outline"
                  title={localizedName(place.names, language)}
                  value={String(count)}
                  onPress={() =>
                    router.push({
                      pathname: '/discover/[kind]/[id]',
                      params: { kind: 'place', id: place.id },
                    })
                  }
                  testID={`atlas-${place.id}`}
                />
              ),
            )}
            {!allCountries && countries.length > COUNTRIES_SHOWN ? (
              <Button onPress={() => setAllCountries(true)} testID="atlas-all">
                {t('atlas.all', { count: countries.length })}
              </Button>
            ) : null}
          </Card>
        </Section>
      </ScrollView>
      <Snackbar visible={nothing} onDismiss={() => setNothing(false)} duration={3000}>
        {t('random.nothing')}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: spacing.xl },
  profile: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, alignItems: 'flex-start' },
  strip: { paddingTop: spacing.sm },
  block: { paddingHorizontal: spacing.md, paddingTop: 12, gap: 12 },
  buttons: { flexDirection: 'row', gap: spacing.sm },
  half: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 112,
    borderRadius: radius.md,
    padding: spacing.md,
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
