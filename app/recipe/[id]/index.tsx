import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Chip,
  Dialog,
  Divider,
  IconButton,
  List,
  Menu,
  Portal,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { deleteRecipe, getRecipe, setFavorite } from '@/db/repositories/recipes';
import { useAtlas } from '@/features/atlas/useAtlas';
import { RecipePhotos } from '@/features/recipes/components/RecipePhotos';
import { IngredientList } from '@/features/recipes/components/IngredientList';
import { ServingsStepper } from '@/features/recipes/components/ServingsStepper';
import { StepList } from '@/features/recipes/components/StepList';
import { formatNumber } from '@/features/recipes/format';
import { VariantDialog } from '@/features/recipes/components/VariantDialog';
import { useCreateVariant } from '@/features/recipes/useCreateVariant';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { useTerms } from '@/features/recipes/useTerms';
import { deletePhotoFiles } from '@/lib/photoFiles';
import { spacing } from '@/theme';

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language, formatMinutes } = useRecipeFormat();
  const { label } = useTerms();
  const { t: tAtlas } = useTranslation('atlas');
  const { placePath, themeName } = useAtlas();
  const mutate = useDbMutation();
  const detail = useDbQuery(useCallback((db) => getRecipe(db, id), [id]));
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [variantOpen, setVariantOpen] = useState(false);
  // Null means "as written": a new recipe or an edited base resets the choice.
  const [chosenServings, setChosenServings] = useState<number | null>(null);
  const [variantFailed, setVariantFailed] = useState(false);
  const { create: createVariant, busy: creatingVariant } = useCreateVariant();

  if (!detail) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ title: '' }} />
        <Text variant="bodyLarge">{t('detail.notFound')}</Text>
      </View>
    );
  }

  const { recipe } = detail;
  const servings = chosenServings ?? recipe.servingsBase;
  const times = (
    [
      ['prep', recipe.prepMin],
      ['cook', recipe.cookMin],
      ['rest', recipe.restMin],
    ] as const
  ).filter((entry): entry is readonly ['prep' | 'cook' | 'rest', number] => !!entry[1]);
  const primaryOrigin = detail.origins.find((origin) => origin.role === 'primary');
  const popularIn = detail.origins.filter((origin) => origin.role === 'popular_in');
  const hasMore = !!(
    recipe.dishLocalName ||
    recipe.sourceAttribution ||
    detail.origins.length > 0 ||
    detail.themeIds.length > 0 ||
    detail.parent ||
    detail.variants.length > 0
  );

  const onDelete = () => {
    setConfirmDelete(false);
    const { photoUris } = mutate((db) => deleteRecipe(db, recipe.id));
    deletePhotoFiles(photoUris);
    router.back();
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: recipe.title,
          headerRight: () => (
            <View style={styles.headerActions}>
              <IconButton
                icon={recipe.isFavorite ? 'star' : 'star-outline'}
                accessibilityLabel={
                  recipe.isFavorite ? t('detail.removeFavorite') : t('detail.addFavorite')
                }
                onPress={() => mutate((db) => setFavorite(db, recipe.id, !recipe.isFavorite))}
                testID="toggle-favorite"
              />
              <Menu
                visible={menuOpen}
                onDismiss={() => setMenuOpen(false)}
                anchor={
                  <IconButton
                    icon="dots-vertical"
                    onPress={() => setMenuOpen(true)}
                    testID="recipe-menu"
                  />
                }
              >
                <Menu.Item
                  leadingIcon="pencil-outline"
                  title={t('detail.edit')}
                  onPress={() => {
                    setMenuOpen(false);
                    router.push({ pathname: '/recipe/[id]/edit', params: { id: recipe.id } });
                  }}
                />
                <Menu.Item
                  leadingIcon="source-branch"
                  title={t('variant.create')}
                  onPress={() => {
                    setMenuOpen(false);
                    setVariantFailed(false);
                    setVariantOpen(true);
                  }}
                />
                <Menu.Item
                  leadingIcon="delete-outline"
                  title={t('detail.delete')}
                  onPress={() => {
                    setMenuOpen(false);
                    setConfirmDelete(true);
                  }}
                />
              </Menu>
            </View>
          ),
        }}
      />

      <ScrollView contentContainerStyle={styles.content}>
        <RecipePhotos
          recipeId={recipe.id}
          photos={detail.photos}
          coverPhotoId={recipe.coverPhotoId}
        />

        <View style={styles.section}>
          <Text variant="headlineSmall">{recipe.title}</Text>
          {recipe.description ? <Text variant="bodyLarge">{recipe.description}</Text> : null}
          <View style={styles.chips}>
            <Chip icon="account-group-outline" compact>
              {t('detail.servings', {
                count: recipe.servingsBase,
                value: formatNumber(recipe.servingsBase, language),
              })}
            </Chip>
            {times.map(([kind, minutes]) => (
              <Chip key={kind} icon="clock-outline" compact>
                {`${t(`detail.${kind}`)} ${formatMinutes(minutes)}`}
              </Chip>
            ))}
            {recipe.difficulty ? (
              <Chip icon="chef-hat" compact>
                {t(`difficulty.${recipe.difficulty}`)}
              </Chip>
            ) : null}
            {recipe.variantType ? (
              <Chip icon="source-branch" compact>
                {t('detail.variantBadge', { type: t(`variant.types.${recipe.variantType}`) })}
              </Chip>
            ) : null}
          </View>
          {recipe.yieldNote ? (
            <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
              {recipe.yieldNote}
            </Text>
          ) : null}
          {recipe.tags.length > 0 || recipe.cuisine || recipe.course ? (
            <View style={styles.chips}>
              {[recipe.cuisine, recipe.course, ...recipe.tags]
                .filter((value): value is string => !!value)
                .map((value) => (
                  <Chip key={value} compact mode="outlined">
                    {label(value)}
                  </Chip>
                ))}
            </View>
          ) : null}
        </View>

        <Divider />
        <View style={styles.section}>
          <Text variant="titleLarge">{t('detail.ingredients')}</Text>
          {detail.ingredients.length > 0 ? (
            <>
              <ServingsStepper
                base={recipe.servingsBase}
                value={servings}
                onChange={setChosenServings}
              />
              <IngredientList
                ingredients={detail.ingredients}
                baseServings={recipe.servingsBase}
                servings={servings}
              />
              {servings !== recipe.servingsBase ? (
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {t('scaling.scaledNote')}
                </Text>
              ) : null}
            </>
          ) : (
            <Text variant="bodyMedium">{t('detail.noIngredients')}</Text>
          )}
        </View>

        <Divider />
        <View style={styles.section}>
          <Text variant="titleLarge">{t('detail.steps')}</Text>
          {detail.steps.length > 0 ? (
            <StepList steps={detail.steps} />
          ) : (
            <Text variant="bodyMedium">{t('detail.noSteps')}</Text>
          )}
        </View>

        {recipe.notes ? (
          <>
            <Divider />
            <View style={styles.section}>
              <Text variant="titleLarge">{t('detail.notes')}</Text>
              <Text variant="bodyLarge">{recipe.notes}</Text>
            </View>
          </>
        ) : null}

        {hasMore ? (
          <List.Accordion
            title={t('detail.more')}
            left={(props) => <List.Icon {...props} icon="book-open-page-variant-outline" />}
          >
            {detail.parent ? (
              <List.Item
                title={detail.parent.title}
                description={
                  recipe.variantSummary
                    ? `${t('detail.variantOf')} · ${recipe.variantSummary}`
                    : t('detail.variantOf')
                }
                descriptionNumberOfLines={3}
                left={(props) => <List.Icon {...props} icon="source-branch" />}
                right={(props) => <List.Icon {...props} icon="chevron-right" />}
                onPress={() =>
                  detail.parent &&
                  router.push({ pathname: '/recipe/[id]', params: { id: detail.parent.id } })
                }
                testID="open-parent"
              />
            ) : null}
            {detail.variants.map((variant) => (
              <List.Item
                key={variant.id}
                title={variant.title}
                description={t('detail.variants')}
                left={(props) => <List.Icon {...props} icon="source-fork" />}
                right={(props) => <List.Icon {...props} icon="chevron-right" />}
                onPress={() =>
                  router.push({ pathname: '/recipe/[id]', params: { id: variant.id } })
                }
              />
            ))}
            {primaryOrigin ? (
              <List.Item
                title={placePath(primaryOrigin.placeId)}
                description={tAtlas('detail.origin')}
                titleNumberOfLines={3}
                left={(props) => <List.Icon {...props} icon="map-marker-outline" />}
              />
            ) : null}
            {popularIn.length > 0 ? (
              <List.Item
                title={popularIn.map((origin) => placePath(origin.placeId)).join('\n')}
                description={tAtlas('detail.popularIn')}
                titleNumberOfLines={8}
                left={(props) => <List.Icon {...props} icon="map-marker-multiple-outline" />}
              />
            ) : null}
            {recipe.dishLocalName ? (
              <List.Item
                title={recipe.dishLocalName}
                description={t('detail.localName')}
                left={(props) => <List.Icon {...props} icon="translate" />}
              />
            ) : null}
            {detail.themeIds.length > 0 ? (
              <View style={styles.accordionChips}>
                <Text variant="labelLarge">{tAtlas('detail.themes')}</Text>
                <View style={styles.chips}>
                  {detail.themeIds.map((id) => (
                    <Chip key={id} compact mode="outlined">
                      {themeName(id)}
                    </Chip>
                  ))}
                </View>
              </View>
            ) : null}
            {recipe.sourceAttribution ? (
              <List.Item
                title={recipe.sourceAttribution}
                description={t('detail.source')}
                left={(props) => <List.Icon {...props} icon="book-outline" />}
              />
            ) : null}
          </List.Accordion>
        ) : null}
      </ScrollView>

      {variantOpen ? (
        <VariantDialog
          parentTitle={recipe.title}
          busy={creatingVariant}
          failed={variantFailed}
          onDismiss={() => setVariantOpen(false)}
          onCreate={(options) => {
            setVariantFailed(false);
            createVariant(recipe.id, options).then(
              (variantId) => {
                setVariantOpen(false);
                // Open the copy for editing; back leads to the variant, then the original.
                router.push({ pathname: '/recipe/[id]', params: { id: variantId } });
                router.push({ pathname: '/recipe/[id]/edit', params: { id: variantId } });
              },
              () => setVariantFailed(true),
            );
          }}
        />
      ) : null}

      <Portal>
        <Dialog visible={confirmDelete} onDismiss={() => setConfirmDelete(false)}>
          <Dialog.Title>{t('detail.deleteTitle')}</Dialog.Title>
          <Dialog.Content style={styles.dialogContent}>
            <Text variant="bodyMedium">{t('detail.deleteBody', { title: recipe.title })}</Text>
            {detail.variants.length > 0 ? (
              <Text variant="bodyMedium">
                {t('detail.deleteVariantsNote', { count: detail.variants.length })}
              </Text>
            ) : null}
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setConfirmDelete(false)}>{t('detail.cancel')}</Button>
            <Button onPress={onDelete} textColor={theme.colors.error} testID="confirm-delete">
              {t('detail.delete')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  headerActions: { flexDirection: 'row' },
  content: { paddingBottom: spacing.xl },
  section: { padding: spacing.md, gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dialogContent: { gap: spacing.sm },
  accordionChips: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
});
