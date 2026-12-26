import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState, type ReactElement } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { MissingPage } from '@/components/MissingPage';
import { useCatalogQuery, useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { getRecipeNutritionInputs, listDietDefinitions } from '@/db/repositories/nutrition';
import { getRecipe, setFavorite, toRecipeInput } from '@/db/repositories/recipes';
import { dishTextFor } from '@/db/repositories/discover';
import { getRecipeFamily } from '@/db/repositories/families';
import { differenceOf, getVariantGroup, makeMainRecipe } from '@/db/repositories/variants';
import { AlsoKnownAs } from '@/features/recipes/components/AlsoKnownAs';
import { DraftCards } from '@/features/drafts/components/DraftCards';
import { DietSummary } from '@/features/diets/DietSummary';
import { NutritionPanel } from '@/features/nutrition/NutritionPanel';
import { RecipePhotos } from '@/features/recipes/components/RecipePhotos';
import { EquipmentList } from '@/features/recipes/components/Equipment';
import { GoodToKnow } from '@/features/recipes/components/GoodToKnow';
import { GuideHint } from '@/features/guide/GuideHint';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useGuideFact } from '@/features/guide/store';
import { HelpButton } from '@/features/help/HelpButton';
import { IngredientList } from '@/features/recipes/components/IngredientList';
import { RecipeHeader } from '@/features/recipes/components/RecipeHeader';
import { RecipeMoreInfo } from '@/features/recipes/components/RecipeMoreInfo';
import { ServingsStepper } from '@/features/recipes/components/ServingsStepper';
import { StepList } from '@/features/recipes/components/StepList';
import { useMentions } from '@/features/recipes/useMentions';
import { ShareTextDialog } from '@/features/export/components/ShareTextDialog';
import { VariantDialog } from '@/features/recipes/components/VariantDialog';
import { VariantStrip } from '@/features/recipes/components/VariantStrip';
import { RecipeLanguages } from '@/features/translation/components/RecipeLanguages';
import { useRecipeView } from '@/features/translation/useRecipeView';
import { useTitleChoice, useViewTitles } from '@/features/titles/useTitles';
import { useCreateVariant } from '@/features/recipes/useCreateVariant';
import { useVariantLabel } from '@/features/recipes/useVariantLabel';
import { spacing } from '@/theme';
import { targetParams } from '@/features/import/target';
import { emptyFields } from '@/features/recipes/fillWithAi';
import { toFormValues } from '@/features/recipes/form';
import { requestTrash } from '@/features/trash/requestTrash';
import { listTopRecipeIds, removeTopRecipe } from '@/db/repositories/profile';
import { useAddToTopTen } from '@/features/profile/useTopTen';
import { useLanguage } from '@/i18n/LanguageProvider';
import { ActionSheet, BottomBar, ChoiceSheet, Message, Section } from '@/ui';

/** Scroll distance after which the photo no longer sits behind the bar. */
const SOLID_BAR_AT = 220;

const NO_LINES: never[] = [];

type Params = { id: string; lang?: string; share?: string };

/** Switching to a variant stays on this screen; a new key starts it fresh for that recipe. */
export default function RecipeDetailScreen() {
  const params = useLocalSearchParams<Params>();
  return <RecipeDetail key={params.id} {...params} />;
}

function RecipeDetail({ id, lang, share }: Params) {
  const { t } = useTranslation('recipes');
  const { t: tp } = useTranslation('pantry');
  const { t: tx } = useTranslation('export');
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  // The photo reaches the top edge; the bar turns solid once the title has scrolled away.
  const [scrolled, setScrolled] = useState(false);
  const { language } = useLanguage();
  const mutate = useDbMutation();
  const view = useRecipeView(id, lang);
  const { detail, shown } = view;
  const titles = useViewTitles(view);
  const mentions = useMentions(shown?.ingredients ?? NO_LINES, view.language);
  const readIn = view.language ?? undefined;
  // A text saved about the dish in Discover shows in its recipes too.
  const dishText = useDbQuery(
    useCallback(
      (db) => {
        const row = getRecipe(db, id)?.recipe;
        return row ? dishTextFor(db, [row.title, row.dishLocalName], readIn ?? language) : '';
      },
      [id, language, readIn],
    ),
  );
  const titleChoice = useTitleChoice(readIn);
  const variantGroup = useDbQuery(
    useCallback((db) => getVariantGroup(db, id, titleChoice), [id, titleChoice]),
  );
  const family = useDbQuery(useCallback((db) => getRecipeFamily(db, id), [id]));
  const dietRules = useCatalogQuery('dietDefinitions', listDietDefinitions);
  const nutritionInputs = useDbQuery(useCallback((db) => getRecipeNutritionInputs(db, id), [id]));
  const { t: tc } = useTranslation();
  const [topMessage, setTopMessage] = useState<string | null>(null);
  const topIds = useDbQuery(listTopRecipeIds);
  const { add: addToTop, question: topQuestion } = useAddToTopTen(() =>
    setTopMessage(tc('profile.top.added')),
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);
  useGuideFact('menu', menuOpen ? 'recipe' : null);
  const [variantOpen, setVariantOpen] = useState(false);
  const kindOf = useVariantLabel();
  const [choosingMain, setChoosingMain] = useState(false);
  // The new main recipe and the one before it, for the message with its way back.
  const [mainChange, setMainChange] = useState<{ name: string; before: string } | null>(null);
  const [shareOpen, setShareOpen] = useState(false);
  // Back from translating for the share dialog: open it again, once.
  const [reopened, setReopened] = useState<string | null>(null);
  const shareKey = share === '1' && lang ? lang : null;
  if (shareKey !== null && reopened !== shareKey) {
    setReopened(shareKey);
    setShareOpen(true);
  }
  // Null means "as written": a new recipe or an edited base resets the choice.
  const [chosenServings, setChosenServings] = useState<number | null>(null);
  const [variantFailed, setVariantFailed] = useState(false);
  const { create: createVariant, busy: creatingVariant } = useCreateVariant();

  if (!detail || !shown) {
    // Just deleted here: nothing to say while the screen slides away.
    return leaving ? null : <MissingPage kind="recipe" />;
  }

  const { recipe } = detail;
  const inTop = topIds.includes(recipe.id);
  const go = (screen: 'edit' | 'optimize' | 'illustrate' | 'diet' | 'family') =>
    router.push({ pathname: `/recipe/[id]/${screen}`, params: { id: recipe.id } });
  /** Edits what is on screen: the words of the translation, or the recipe itself. */
  const edit = () => {
    if (!view.current) return go('edit');
    router.push({
      pathname: '/recipe/[id]/translate',
      params: { id: recipe.id, to: view.current.language },
    });
  };
  const newVariant = () => {
    setVariantFailed(false);
    setVariantOpen(true);
  };
  const mainId = variantGroup[0]?.id ?? recipe.id;
  const makeMain = (next: string) => {
    if (next === mainId) return;
    const before = mutate((db) => makeMainRecipe(db, next));
    setMainChange({ name: variantGroup.find((row) => row.id === next)?.title ?? '', before });
  };
  const openPantryCheck = () =>
    router.push({
      pathname: '/recipe/[id]/pantry',
      params: { id: recipe.id, servings: String(servings) },
    });
  // Round buttons with their own ground, readable on any photo.
  const buttonGround = theme.colors.elevation.level2;
  // Offered only when there is something the AI could fill in.
  const hasGaps = emptyFields(toFormValues(toRecipeInput(detail), language)).length > 0;
  const servings = chosenServings ?? recipe.servingsBase;

  const onDelete = () =>
    requestTrash({
      kind: 'recipe',
      ids: [recipe.id],
      name: recipe.title,
      note:
        detail.variants.length > 0
          ? t('detail.deleteVariantsNote', { count: detail.variants.length })
          : undefined,
      onDone: () => {
        setLeaving(true);
        router.back();
      },
    });

  return (
    <>
      <Stack.Screen
        options={{
          title: scrolled ? titles.title : '',
          headerTransparent: true,
          headerShadowVisible: false,
          headerStyle: {
            backgroundColor: scrolled ? theme.colors.surface : 'transparent',
          },
          headerBackVisible: false,
          headerLeft: () => (
            <IconButton
              icon="arrow-left"
              mode="contained"
              containerColor={buttonGround}
              iconColor={theme.colors.onSurface}
              size={22}
              style={styles.headerButton}
              accessibilityLabel={t('family.back')}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
              testID="recipe-back"
            />
          ),
          headerRight: () => (
            <View style={styles.headerActions}>
              <HelpButton
                topic="recipe"
                containerColor={buttonGround}
                style={styles.headerButton}
              />
              <IconButton
                icon={recipe.isFavorite ? 'star' : 'star-outline'}
                mode="contained"
                containerColor={buttonGround}
                iconColor={recipe.isFavorite ? theme.colors.tertiary : theme.colors.onSurface}
                size={22}
                style={styles.headerButton}
                accessibilityLabel={
                  recipe.isFavorite ? t('detail.removeFavorite') : t('detail.addFavorite')
                }
                onPress={() => mutate((db) => setFavorite(db, recipe.id, !recipe.isFavorite))}
                testID="toggle-favorite"
              />
              <IconButton
                icon="dots-vertical"
                mode="contained"
                containerColor={buttonGround}
                iconColor={theme.colors.onSurface}
                size={22}
                style={styles.headerButton}
                accessibilityLabel={t('detail.menu')}
                onPress={() => setMenuOpen(true)}
                testID="recipe-menu"
              />
            </View>
          ),
        }}
      />

      <ActionSheet
        visible={menuOpen}
        hint={<GuideHint inset={spacing.md} at="aiFill.fill" />}
        onDismiss={() => setMenuOpen(false)}
        groups={[
          [
            {
              key: 'edit',
              icon: 'pencil-outline',
              title: t('detail.edit'),
              onPress: edit,
              testID: 'menu-edit',
            },
            {
              key: 'share',
              icon: 'share-variant-outline',
              title: tx('menu'),
              onPress: () => setShareOpen(true),
              testID: 'menu-share-text',
            },
            {
              key: 'pantry',
              icon: 'fridge-outline',
              title: tp('check.menu'),
              onPress: openPantryCheck,
              testID: 'menu-pantry',
            },
            {
              key: 'top',
              icon: inTop ? 'trophy' : 'trophy-outline',
              title: inTop ? tc('profile.top.menuRemove') : tc('profile.top.menuAdd'),
              onPress: () => {
                if (!inTop) {
                  addToTop(recipe.id);
                  return;
                }
                mutate((db) => removeTopRecipe(db, recipe.id));
                setTopMessage(tc('profile.top.removed'));
              },
              testID: 'menu-top',
            },
            {
              key: 'family',
              icon: 'family-tree',
              title: t('family.menu'),
              onPress: () => go('family'),
              testID: 'menu-family',
            },
            {
              key: 'variant',
              icon: 'source-branch',
              title: t('variant.create'),
              onPress: newVariant,
              testID: 'menu-variant',
            },
            ...(variantGroup.length > 1
              ? [
                  recipe.id === mainId
                    ? {
                        key: 'main',
                        icon: 'swap-vertical',
                        title: t('variant.chooseMain'),
                        onPress: () => setChoosingMain(true),
                        testID: 'menu-choose-main',
                      }
                    : {
                        key: 'main',
                        icon: 'arrow-up-bold-circle-outline',
                        title: t('variant.makeMain'),
                        onPress: () => makeMain(recipe.id),
                        testID: 'menu-make-main',
                      },
                ]
              : []),
          ],
          [
            ...(hasGaps
              ? [
                  {
                    key: 'fill',
                    icon: 'creation-outline',
                    title: t('fillAi.menu'),
                    onPress: () =>
                      router.push({
                        pathname: '/recipe/[id]/edit',
                        params: { id: recipe.id, ai: '1' },
                      }),
                    testID: 'menu-fill-ai',
                    wrap: (row: ReactElement) => (
                      <GuideTarget at="aiFill.fill" shape="row">
                        {row}
                      </GuideTarget>
                    ),
                  },
                ]
              : []),
            {
              key: 'diet',
              icon: 'food-apple-outline',
              title: t('dietVariant.menu'),
              onPress: () => go('diet'),
              testID: 'menu-diet-variant',
            },
            {
              key: 'optimize',
              icon: 'auto-fix',
              title: t('optimize.menu'),
              onPress: () => go('optimize'),
              testID: 'menu-optimize',
            },
            {
              key: 'illustrate',
              icon: 'palette-outline',
              title: t('illustrate.menu'),
              onPress: () => go('illustrate'),
              testID: 'menu-illustrate',
            },
          ],
          [
            {
              key: 'delete',
              icon: 'delete-outline',
              title: t('detail.delete'),
              destructive: true,
              onPress: onDelete,
              testID: 'menu-delete',
            },
          ],
        ]}
      />

      {topQuestion}
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={64}
        onScroll={(event) => setScrolled(event.nativeEvent.contentOffset.y > SOLID_BAR_AT)}
      >
        <RecipePhotos
          recipeId={recipe.id}
          photos={detail.photos}
          coverPhotoId={recipe.coverPhotoId}
          wikidataId={recipe.wikidataId}
          title={shown.recipe.title}
          topInset={insets.top + 56}
        />

        <RecipeHeader
          recipe={shown.recipe}
          titles={titles}
          variants={
            variantGroup.length > 1 ? (
              <VariantStrip
                members={variantGroup}
                currentId={recipe.id}
                summary={differenceOf(shown.recipe)}
                onSelect={(next) => router.setParams({ id: next, share: undefined })}
                onCreate={newVariant}
              />
            ) : undefined
          }
        />
        <DraftCards recipeId={recipe.id} style={styles.drafts} />
        <RecipeLanguages recipeId={recipe.id} view={view} />
        <AlsoKnownAs recipe={recipe} family={family} />

        <Section title={t('detail.ingredients')}>
          {detail.ingredients.length > 0 ? (
            <>
              <ServingsStepper
                base={recipe.servingsBase}
                value={servings}
                size={shown.recipe.servingSize}
                onChange={setChosenServings}
              />
              <IngredientList
                ingredients={shown.ingredients}
                baseServings={recipe.servingsBase}
                servings={servings}
                language={readIn}
              />
              {servings !== recipe.servingsBase ? (
                <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                  {t('scaling.scaledNote')}
                </Text>
              ) : null}
              <Button
                mode="contained-tonal"
                icon="fridge-outline"
                onPress={openPantryCheck}
                testID="check-pantry"
              >
                {t('detail.checkPantry')}
              </Button>
            </>
          ) : (
            <Text variant="bodyMedium">{t('detail.noIngredients')}</Text>
          )}
        </Section>

        {recipe.appliances.length > 0 ? (
          <>
            <Section title={t('detail.equipment')}>
              <EquipmentList items={recipe.appliances} />
            </Section>
          </>
        ) : null}

        <Section title={t('detail.steps')}>
          {detail.steps.length > 0 ? (
            <StepList steps={shown.steps} mentions={mentions} />
          ) : (
            <Text variant="bodyMedium">{t('detail.noSteps')}</Text>
          )}
        </Section>

        {shown.recipe.notes ? (
          <Section title={t('detail.notes')}>
            <Text variant="bodyLarge">{shown.recipe.notes}</Text>
          </Section>
        ) : null}
        <GoodToKnow text={shown.recipe.goodToKnow ?? dishText} />

        <Section title={t('nutrition.title')} action={<HelpButton topic="nutrition" />}>
          <NutritionPanel
            inputs={nutritionInputs}
            baseServings={recipe.servingsBase}
            servings={servings}
            servingSize={shown.recipe.servingSize}
          />
          <DietSummary inputs={nutritionInputs} rules={dietRules} servings={recipe.servingsBase} />
        </Section>

        <RecipeMoreInfo detail={shown} />
      </ScrollView>

      {detail.steps.length > 0 ? (
        <BottomBar>
          <GuideTarget at="cook.start" shape="pill" style={styles.cookButton}>
            <Button
              mode="contained"
              icon="chef-hat"
              contentStyle={styles.cookContent}
              onPress={() =>
                router.push({
                  pathname: '/recipe/[id]/cook',
                  params: {
                    id: recipe.id,
                    servings: String(servings),
                    ...(readIn ? { lang: readIn } : {}),
                  },
                })
              }
              testID="start-cooking"
            >
              {t('cooking.start')}
            </Button>
          </GuideTarget>
        </BottomBar>
      ) : null}

      <Message
        text={topMessage}
        onDismiss={() => setTopMessage(null)}
        wrapperStyle={styles.aboveBar}
      />

      <Message
        text={mainChange && t('variant.isMain', { title: mainChange.name })}
        onDismiss={() => setMainChange(null)}
        wrapperStyle={styles.aboveBar}
        action={{
          label: tc('trash.undo'),
          onPress: () => {
            if (mainChange) mutate((db) => makeMainRecipe(db, mainChange.before));
          },
        }}
      />
      <ChoiceSheet
        visible={choosingMain}
        title={t('variant.chooseMain')}
        value={mainId}
        options={variantGroup.map((row) => ({
          value: row.id,
          label: t('variant.choice', { title: row.title, kind: kindOf(row) }),
          testID: `main-${row.id}`,
        }))}
        onChange={makeMain}
        onDismiss={() => setChoosingMain(false)}
      />

      {shareOpen ? (
        <ShareTextDialog
          visible
          view={{ ...view, detail }}
          servings={servings}
          nutritionInputs={nutritionInputs}
          family={family}
          onDismiss={() => setShareOpen(false)}
          onTranslate={(to) => {
            setShareOpen(false);
            view.choose(to);
            // Forget the last way back, so the same language opens the dialog again.
            setReopened(null);
            router.setParams({ share: undefined });
            router.push({
              pathname: '/recipe/[id]/translate',
              params: { id: recipe.id, to, share: '1' },
            });
          }}
        />
      ) : null}

      {variantOpen ? (
        <VariantDialog
          parentTitle={recipe.title}
          busy={creatingVariant}
          failed={variantFailed}
          onDismiss={() => setVariantOpen(false)}
          onImport={(options) => {
            setVariantOpen(false);
            router.push({
              pathname: '/recipe/import',
              params: targetParams({ kind: 'variant', of: recipe.id, ...options }),
            });
          }}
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
    </>
  );
}

const styles = StyleSheet.create({
  aboveBar: { bottom: 80 + spacing.md },
  headerActions: { flexDirection: 'row' },
  content: { paddingBottom: spacing.xl },
  drafts: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  headerButton: { margin: 2 },
  cookButton: { flex: 1 },
  cookContent: { minHeight: 48 },
});
