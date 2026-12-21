import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Divider, IconButton, Menu, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { getRecipeNutritionInputs, listDietDefinitions } from '@/db/repositories/nutrition';
import { deleteRecipe, getRecipe, setFavorite, toRecipeInput } from '@/db/repositories/recipes';
import { getRecipeFamily } from '@/db/repositories/families';
import { AlsoKnownAs } from '@/features/recipes/components/AlsoKnownAs';
import { DietSummary } from '@/features/diets/DietSummary';
import { NutritionPanel } from '@/features/nutrition/NutritionPanel';
import { RecipePhotos } from '@/features/recipes/components/RecipePhotos';
import { EquipmentList } from '@/features/recipes/components/Equipment';
import { IngredientList } from '@/features/recipes/components/IngredientList';
import { RecipeHeader } from '@/features/recipes/components/RecipeHeader';
import { RecipeMoreInfo } from '@/features/recipes/components/RecipeMoreInfo';
import { ServingsStepper } from '@/features/recipes/components/ServingsStepper';
import { StepList } from '@/features/recipes/components/StepList';
import { ShareTextDialog } from '@/features/export/components/ShareTextDialog';
import { VariantDialog } from '@/features/recipes/components/VariantDialog';
import { useCreateVariant } from '@/features/recipes/useCreateVariant';
import { deletePhotoFiles } from '@/lib/photoFiles';
import { spacing } from '@/theme';
import { emptyFields } from '@/features/recipes/fillWithAi';
import { toFormValues } from '@/features/recipes/form';
import { useLanguage } from '@/i18n/LanguageProvider';
import { ConfirmDialog, Section } from '@/ui';

export default function RecipeDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('recipes');
  const { t: tp } = useTranslation('pantry');
  const { t: tx } = useTranslation('export');
  const theme = useTheme();
  const { language } = useLanguage();
  const mutate = useDbMutation();
  const detail = useDbQuery(useCallback((db) => getRecipe(db, id), [id]));
  const family = useDbQuery(useCallback((db) => getRecipeFamily(db, id), [id]));
  const dietRules = useCatalogQuery('dietDefinitions', listDietDefinitions);
  const nutritionInputs = useDbQuery(useCallback((db) => getRecipeNutritionInputs(db, id), [id]));
  const [menuOpen, setMenuOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [variantOpen, setVariantOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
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
  // Offered only when there is something the AI could fill in.
  const hasGaps = emptyFields(toFormValues(toRecipeInput(detail), language)).length > 0;
  const servings = chosenServings ?? recipe.servingsBase;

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
                  leadingIcon="creation-outline"
                  title={t('optimize.menu')}
                  onPress={() => {
                    setMenuOpen(false);
                    router.push({ pathname: '/recipe/[id]/optimize', params: { id: recipe.id } });
                  }}
                  testID="menu-optimize"
                />
                <Menu.Item
                  leadingIcon="share-variant-outline"
                  title={tx('menu')}
                  onPress={() => {
                    setMenuOpen(false);
                    setShareOpen(true);
                  }}
                  testID="menu-share-text"
                />
                <Menu.Item
                  leadingIcon="fridge-outline"
                  title={tp('check.menu')}
                  onPress={() => {
                    setMenuOpen(false);
                    router.push({
                      pathname: '/recipe/[id]/pantry',
                      params: { id: recipe.id, servings: String(servings) },
                    });
                  }}
                  testID="menu-pantry"
                />
                {hasGaps ? (
                  <Menu.Item
                    leadingIcon="creation-outline"
                    title={t('fillAi.menu')}
                    onPress={() => {
                      setMenuOpen(false);
                      router.push({
                        pathname: '/recipe/[id]/edit',
                        params: { id: recipe.id, ai: '1' },
                      });
                    }}
                    testID="menu-fill-ai"
                  />
                ) : null}
                <Menu.Item
                  leadingIcon="palette-outline"
                  title={t('illustrate.menu')}
                  onPress={() => {
                    setMenuOpen(false);
                    router.push({ pathname: '/recipe/[id]/illustrate', params: { id: recipe.id } });
                  }}
                  testID="menu-illustrate"
                />
                <Menu.Item
                  leadingIcon="food-apple-outline"
                  title={t('dietVariant.menu')}
                  onPress={() => {
                    setMenuOpen(false);
                    router.push({ pathname: '/recipe/[id]/diet', params: { id: recipe.id } });
                  }}
                  testID="menu-diet-variant"
                />
                <Menu.Item
                  leadingIcon="family-tree"
                  title={t('family.menu')}
                  onPress={() => {
                    setMenuOpen(false);
                    router.push({ pathname: '/recipe/[id]/family', params: { id: recipe.id } });
                  }}
                  testID="menu-family"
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

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <RecipePhotos
          recipeId={recipe.id}
          photos={detail.photos}
          coverPhotoId={recipe.coverPhotoId}
          wikidataId={recipe.wikidataId}
          title={recipe.title}
        />

        <RecipeHeader recipe={recipe} />
        <AlsoKnownAs recipe={recipe} family={family} />

        <Divider />
        <Section title={t('detail.ingredients')}>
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
        </Section>

        {recipe.appliances.length > 0 ? (
          <>
            <Divider />
            <Section title={t('detail.equipment')}>
              <EquipmentList items={recipe.appliances} />
            </Section>
          </>
        ) : null}

        <Divider />
        <Section title={t('nutrition.title')}>
          <NutritionPanel
            inputs={nutritionInputs}
            baseServings={recipe.servingsBase}
            servings={servings}
          />
          <DietSummary inputs={nutritionInputs} rules={dietRules} servings={recipe.servingsBase} />
        </Section>

        <Divider />
        <Section title={t('detail.steps')}>
          {detail.steps.length > 0 ? (
            <Button
              mode="contained"
              icon="chef-hat"
              style={styles.cookButton}
              onPress={() =>
                router.push({
                  pathname: '/recipe/[id]/cook',
                  params: { id: recipe.id, servings: String(servings) },
                })
              }
              testID="start-cooking"
            >
              {t('cooking.start')}
            </Button>
          ) : null}
          {detail.steps.length > 0 ? (
            <StepList steps={detail.steps} />
          ) : (
            <Text variant="bodyMedium">{t('detail.noSteps')}</Text>
          )}
        </Section>

        {recipe.notes ? (
          <>
            <Divider />
            <Section title={t('detail.notes')}>
              <Text variant="bodyLarge">{recipe.notes}</Text>
            </Section>
          </>
        ) : null}

        <RecipeMoreInfo detail={detail} />
      </ScrollView>

      {shareOpen ? (
        <ShareTextDialog
          visible
          detail={detail}
          servings={servings}
          nutritionInputs={nutritionInputs}
          family={family}
          onDismiss={() => setShareOpen(false)}
        />
      ) : null}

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

      <ConfirmDialog
        visible={confirmDelete}
        title={t('detail.deleteTitle')}
        body={
          <>
            <Text variant="bodyMedium">{t('detail.deleteBody', { title: recipe.title })}</Text>
            {detail.variants.length > 0 ? (
              <Text variant="bodyMedium">
                {t('detail.deleteVariantsNote', { count: detail.variants.length })}
              </Text>
            ) : null}
          </>
        }
        cancelLabel={t('detail.cancel')}
        confirmLabel={t('detail.delete')}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={onDelete}
        destructive
        confirmTestID="confirm-delete"
      />
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.lg },
  headerActions: { flexDirection: 'row' },
  content: { paddingBottom: spacing.xl },
  cookButton: { alignSelf: 'flex-start' },
});
