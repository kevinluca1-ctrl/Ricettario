import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation } from '@/db/DatabaseProvider';
import { removeTopRecipe, setTopRecipes, TOP_LIMIT } from '@/db/repositories/profile';
import { ReorderSheet } from '@/features/recipes/components/ReorderSheet';
import { spacing } from '@/theme';
import { Card, ListRow } from '@/ui';

import { PickDialog } from './PickDialog';
import { recipeOption, useAddToTopTen, useTopRecipes } from './useTopTen';

/** Up to ten recipes in the user's own order. */
export function TopRecipes() {
  const { t } = useTranslation();
  const theme = useTheme();
  const mutate = useDbMutation();
  const { top, recipes } = useTopRecipes();
  const { add, question } = useAddToTopTen();
  const [picking, setPicking] = useState(false);
  const [sorting, setSorting] = useState(false);
  const others = recipes.filter((recipe) => !top.some((other) => other.id === recipe.id));
  const muted = { color: theme.colors.onSurfaceVariant };

  return (
    <View style={styles.wrap}>
      <Text variant="bodySmall" style={muted}>
        {t('profile.top.hint', { count: top.length, limit: TOP_LIMIT })}
      </Text>
      {top.length > 0 ? (
        <Card testID="top-recipes">
          {top.map((recipe, index) => (
            <View
              key={recipe.id}
              style={[
                styles.row,
                index > 0 && {
                  borderTopWidth: StyleSheet.hairlineWidth,
                  borderTopColor: theme.colors.outlineVariant,
                },
              ]}
            >
              <View style={styles.grow}>
                <ListRow
                  plain
                  start={
                    <Text
                      variant="titleMedium"
                      style={[styles.rank, { color: theme.colors.primary }]}
                    >
                      {index + 1}
                    </Text>
                  }
                  title={recipe.title}
                  overline={recipe.otherTitle}
                  onPress={() =>
                    router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } })
                  }
                  testID={`top-${index}`}
                />
              </View>
              <IconButton
                icon="close"
                size={20}
                style={styles.remove}
                accessibilityLabel={t('profile.top.remove', { title: recipe.title })}
                onPress={() => mutate((db) => removeTopRecipe(db, recipe.id))}
                testID={`top-remove-${index}`}
              />
            </View>
          ))}
        </Card>
      ) : null}
      <View style={styles.buttons}>
        <Button
          mode="outlined"
          icon="plus"
          disabled={others.length === 0}
          onPress={() => setPicking(true)}
          testID="top-add"
        >
          {t('profile.top.add')}
        </Button>
        {top.length > 1 ? (
          <Button icon="swap-vertical" onPress={() => setSorting(true)} testID="top-sort">
            {t('profile.top.sort')}
          </Button>
        ) : null}
      </View>
      {picking ? (
        <PickDialog
          title={t('profile.top.add')}
          options={others.map(recipeOption)}
          value={null}
          onPick={(id) => {
            if (id) add(id);
          }}
          onDismiss={() => setPicking(false)}
        />
      ) : null}
      {question}
      {sorting ? (
        <ReorderSheet
          title={t('profile.top.title')}
          items={top}
          keyOf={(recipe) => recipe.id}
          renderLabel={(recipe) => <Text variant="bodyLarge">{recipe.title}</Text>}
          onCancel={() => setSorting(false)}
          onDone={(order) => {
            setSorting(false);
            mutate((db) =>
              setTopRecipes(
                db,
                order.map((recipe) => recipe.id),
              ),
            );
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.xs },
  grow: { flex: 1 },
  rank: { width: 24, textAlign: 'center' },
  remove: { margin: 0, width: 48, height: 48 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
