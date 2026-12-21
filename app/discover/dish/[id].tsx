import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery } from '@/db/DatabaseProvider';
import { listDishes } from '@/db/repositories/dishes';
import { localizedName } from '@/db/repositories/ingredients';
import { useAtlas } from '@/features/atlas/useAtlas';
import { LearnCard } from '@/features/discover/components/LearnCard';
import { RecipeStrip } from '@/features/discover/components/RecipeStrip';
import { hasFood } from '@/features/discover/tonight';
import { useDiscover } from '@/features/discover/useDiscover';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { useTerms } from '@/features/recipes/useTerms';
import { fold } from '@/features/search/text';
import { spacing } from '@/theme';
import { BottomBar, CardGroup, Chip, ListRow } from '@/ui';

/** A dish of the built-in library: what it is, its main foods, and two ways to a recipe. */
export default function DishScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('discover');
  const theme = useTheme();
  const dish = useCatalogQuery('dishes', listDishes).find((row) => row.id === id);
  const { language, placePath } = useAtlas();
  const { label } = useTerms();
  const { formatMinutes } = useRecipeFormat();
  const { recipeItems, atHome, foodName } = useDiscover();
  if (!dish) return null;

  const name = localizedName(dish.names, language);
  const others = [
    ...new Set([dish.names.local, dish.names.de, dish.names.en, dish.names.it, ...dish.aliases]),
  ].filter((other): other is string => !!other && fold(other) !== fold(name));
  const names = new Set([name, ...others].map(fold));
  const own = recipeItems.filter(({ recipe }) => names.has(fold(recipe.title)));
  const minutes = (dish.prepMin ?? 0) + (dish.cookMin ?? 0);
  const facts = [
    dish.cuisine && label(dish.cuisine),
    dish.course && label(dish.course),
    minutes > 0 && t('dish.about', { time: formatMinutes(minutes) }),
  ].filter(Boolean);
  const { placeId } = dish;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: '' }} />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <View style={styles.padded}>
          <Text variant="headlineMedium">{name}</Text>
          {others.length > 0 ? (
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {t('dish.also', { names: others.join(', ') })}
            </Text>
          ) : null}
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            {facts.join(' · ')}
          </Text>
        </View>
        {placeId ? (
          <View style={styles.padded}>
            <Chip
              icon="map-marker-outline"
              onPress={() =>
                router.push({
                  pathname: '/discover/[kind]/[id]',
                  params: { kind: 'place', id: placeId },
                })
              }
              style={styles.start}
              testID="dish-place"
            >
              {placePath(placeId)}
            </Chip>
          </View>
        ) : null}
        {own.length > 0 ? (
          <View style={styles.section}>
            <Text variant="titleLarge" style={styles.padded}>
              {t('list.own')}
            </Text>
            <RecipeStrip items={own.map(({ recipe }) => ({ recipe }))} />
          </View>
        ) : null}
        {dish.keyIngredientIds.length > 0 ? (
          <View style={styles.padded}>
            <CardGroup title={t('dish.foods')}>
              {dish.keyIngredientIds.map((food, index) => {
                const home = hasFood(food, atHome);
                return (
                  <ListRow
                    key={food}
                    divider={index > 0}
                    title={foodName(food)}
                    end={
                      home ? (
                        <View style={styles.home}>
                          <Icon source="check" size={18} color={theme.colors.secondary} />
                          <Text variant="labelMedium">{t('dish.atHome')}</Text>
                        </View>
                      ) : null
                    }
                    testID={`dish-food-${food}`}
                  />
                );
              })}
            </CardGroup>
          </View>
        ) : null}
        <View style={styles.padded}>
          <LearnCard
            subject="dish"
            refId={dish.id}
            name={dish.names.local ?? name}
            context={placeId ? placePath(placeId) : ''}
          />
        </View>
      </ScrollView>
      <BottomBar>
        <Button
          mode="outlined"
          icon="pencil-outline"
          style={styles.action}
          contentStyle={styles.actionContent}
          onPress={() => router.push({ pathname: '/recipe/new', params: { dish: dish.id } })}
          testID="dish-write"
        >
          {t('dish.write')}
        </Button>
        <Button
          mode="contained"
          icon="magnify"
          style={styles.action}
          contentStyle={styles.actionContent}
          onPress={() =>
            router.push({ pathname: '/recipe/import', params: { meal: dish.names.en ?? name } })
          }
          testID="dish-find"
        >
          {t('dish.find')}
        </Button>
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { gap: 20, paddingBottom: spacing.xl },
  padded: { paddingHorizontal: spacing.md, gap: 4 },
  section: { gap: 12 },
  start: { alignSelf: 'flex-start' },
  home: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  action: { flex: 1 },
  actionContent: { minHeight: 48 },
});
