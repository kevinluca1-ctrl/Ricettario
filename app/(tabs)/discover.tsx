import { router, Tabs } from 'expo-router';
import { Fragment, useCallback, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { localizedName } from '@/db/repositories/ingredients';
import { useDbQuery } from '@/db/DatabaseProvider';
import { getProfile } from '@/db/repositories/profile';
import { useAtlas } from '@/features/atlas/useAtlas';
import { CollectionTile } from '@/features/discover/components/CollectionTile';
import { DishList } from '@/features/discover/components/DishList';
import { IdeasCard } from '@/features/discover/components/IdeasCard';
import { RecipeStrip } from '@/features/discover/components/RecipeStrip';
import { SeasonSection } from '@/features/discover/components/SeasonSection';
import { orderSections, pageOf, type DiscoverSection } from '@/features/discover/sections';
import { pickTiles, weekOf } from '@/features/discover/tiles';
import { dishesTonight, recipesTonight } from '@/features/discover/tonight';
import { useCollectionChoices } from '@/features/discover/useCollectionChoices';
import { useCollections } from '@/features/discover/useCollections';
import { useDiscover } from '@/features/discover/useDiscover';
import { useCookability } from '@/features/pantry/useCookability';
import { HelpButton } from '@/features/help/HelpButton';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { fromHome } from '@/features/profile/home';
import { PAIRED_LABEL, spacing } from '@/theme';
import { Card, Chip, ListRow, Message, Section } from '@/ui';

const COUNTRIES_SHOWN = 6;
const RECIPES_TONIGHT = 8;
const DISHES_TONIGHT = 5;

/** Ideas from what is at home, the season, collections and the culinary atlas. */
export default function DiscoverScreen() {
  const { t } = useTranslation('discover');
  const { t: tr } = useTranslation('recipes');
  const theme = useTheme();
  const { places, placeName } = useAtlas();
  const profile = useDbQuery(getProfile);
  const { dietProfile, avoidAllergens, discoverOrder, discoverHidden } = usePreferences();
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
  const [tonightPage, setTonightPage] = useState(0);
  const [today] = useState(() => new Date());
  const month = today.getMonth() + 1;

  const recipes = useMemo(() => recipeItems.map((item) => item.recipe), [recipeItems]);
  const liked = useCallback(
    ({ cuisine }: { cuisine: string | null }) =>
      cuisine !== null && profile.cuisines.includes(cuisine),
    [profile.cuisines],
  );
  const tonight = useMemo(() => recipesTonight(recipes, cook, { liked }), [recipes, cook, liked]);
  const newDishes = useMemo(
    () => dishItems.map((item) => item.dish).filter((dish) => !isOwn(dish)),
    [dishItems, isOwn],
  );
  const ideas = useMemo(() => dishesTonight(newDishes, atHome, liked), [newDishes, atHome, liked]);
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
  const entries = useCollections(recipeItems, dishItems, profile.cuisines);
  const { pinned, hidden } = useCollectionChoices();
  const tiles = pickTiles(entries, {
    month,
    week: weekOf(today),
    pinned,
    hidden,
    favourites: profile.cuisines,
  });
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

  const sections: Record<DiscoverSection, ReactNode> = {
    tonight: (
      <>
        <Section title={t('tonight.title')} testID="discover-tonight">
          {tonight.length === 0 && ideas.length === 0 ? (
            <Text style={muted}>{t('tonight.empty')}</Text>
          ) : null}
        </Section>
        {tonight.length > 0 ? (
          <View style={styles.strip}>
            <RecipeStrip
              testID="tonight-recipes"
              items={pageOf(tonight, tonightPage, RECIPES_TONIGHT).map(({ recipe, missing }) => ({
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
              dishes={pageOf(ideas, tonightPage, DISHES_TONIGHT).map((idea) => ({
                dish: idea.dish,
                note:
                  idea.missing.length === 0
                    ? t('tonight.keysHome')
                    : t('tonight.missingList', { list: idea.missing.map(foodName).join(', ') }),
              }))}
            />
          ) : null}
          {tonight.length > RECIPES_TONIGHT || ideas.length > DISHES_TONIGHT ? (
            <Button
              icon="refresh"
              style={styles.start}
              onPress={() => setTonightPage((page) => page + 1)}
              testID="tonight-more"
            >
              {t('tonight.more')}
            </Button>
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
              maxFontSizeMultiplier={PAIRED_LABEL}
              onPress={() => random('own')}
              testID="random-own"
            >
              {t('random.own')}
            </Button>
            <Button
              mode="outlined"
              icon="compass-outline"
              style={styles.half}
              maxFontSizeMultiplier={PAIRED_LABEL}
              onPress={() => random('new')}
              testID="random-new"
            >
              {t('random.new')}
            </Button>
          </View>
        </View>
      </>
    ),
    home: home ? (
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
    ) : null,
    season: <SeasonSection month={month} foodName={foodName} foodById={foodById} />,
    collections: (
      <Section title={t('collections.title')} testID="discover-collections">
        <View style={styles.tiles}>
          {tiles.map(({ rule, items }) => (
            <CollectionTile key={rule.id} rule={rule} count={items.size} />
          ))}
        </View>
        <Button
          style={styles.start}
          onPress={() => router.push('/discover/collections')}
          testID="collections-all"
        >
          {t('collections.all')}
        </Button>
      </Section>
    ),
    atlas: (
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
    ),
  };

  return (
    <View style={styles.screen}>
      <Tabs.Screen options={{ headerRight: () => <HelpButton topic="discover" /> }} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.top}>
          <Chip
            icon="tune-variant"
            onPress={() => router.push('/discover/arrange')}
            testID="discover-arrange"
          >
            {t('arrange.title')}
          </Chip>
          {hasProfile ? (
            <Chip
              icon="food-apple-outline"
              selected
              onPress={() => router.push('/settings/food')}
              testID="discover-profile"
            >
              {t('profile.active')}
            </Chip>
          ) : null}
        </View>
        {orderSections(discoverOrder)
          .filter((section) => !discoverHidden.includes(section))
          .map((section) => (
            <Fragment key={section}>{sections[section]}</Fragment>
          ))}
      </ScrollView>
      <Message text={nothing ? t('random.nothing') : null} onDismiss={() => setNothing(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingBottom: spacing.xl },
  top: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  strip: { paddingTop: spacing.sm },
  block: { paddingHorizontal: spacing.md, paddingTop: 12, gap: 12 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  // Side by side when both fit, otherwise below each other.
  half: { flexGrow: 1 },
  start: { alignSelf: 'flex-start' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
});
