import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import {
  listMyCollections,
  saveMyCollection,
  type MyCollectionInput,
} from '@/db/repositories/discover';
import { localizedName } from '@/db/repositories/ingredients';
import { inCollection } from '@/features/discover/collections';
import { useCollectionChoices } from '@/features/discover/useCollectionChoices';
import { ruleOf } from '@/features/discover/useCollections';
import { recipeOption } from '@/features/profile/useTopTen';
import { useDiscover } from '@/features/discover/useDiscover';
import { LeaveQuestion } from '@/features/pantry/components/LeaveQuestion';
import { PickDialog } from '@/features/profile/PickDialog';
import { TermField } from '@/features/recipes/components/TermPicker';
import { spacing } from '@/theme';
import { FormScroll, BottomBar, Chip, Segmented, StableTextInput } from '@/ui';

const NAME_MAX = 60;
const MINUTES = [15, 30, 60, 120];
const PREVIEW = 'preview';

const EMPTY: MyCollectionInput = {
  name: '',
  kind: 'rule',
  cuisines: [],
  courses: [],
  ingredientIds: [],
  maxMinutes: null,
  dietIds: [],
  recipeIds: [],
};

const toggled = (list: readonly string[], id: string) =>
  list.includes(id) ? list.filter((other) => other !== id) : [...list, id];

/** A collection of the user's own: by rules, or recipes picked by hand. */
export default function MyCollectionScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { t } = useTranslation('discover');
  const theme = useTheme();
  const mutate = useDbMutation();
  const stored = useDbQuery(listMyCollections).find((item) => item.id === id);
  const { togglePin } = useCollectionChoices();
  const { language, recipeItems, dishItems, foodById, foodName, rules } = useDiscover();
  const [draft, setDraft] = useState<MyCollectionInput>(() => stored ?? EMPTY);
  const [changed, setChanged] = useState(false);
  const [saved, setSaved] = useState(false);
  const [picking, setPicking] = useState<'food' | 'recipe' | null>(null);
  // Only once the leave question is switched off.
  useEffect(() => {
    if (saved) router.back();
  }, [saved]);

  const set = (patch: Partial<MyCollectionInput>) => {
    setChanged(true);
    setDraft((current) => ({ ...current, ...patch }));
  };
  const picked = draft.kind === 'picked';
  const isEmpty = picked
    ? draft.recipeIds.length === 0
    : draft.cuisines.length +
        draft.courses.length +
        draft.ingredientIds.length +
        draft.dietIds.length ===
        0 && !draft.maxMinutes;
  const count = useMemo(() => {
    const rule = ruleOf({ ...draft, id: PREVIEW, createdAt: 0, updatedAt: 0 });
    return (
      recipeItems.filter((item) => inCollection(rule, item.match, item.recipe.id)).length +
      dishItems.filter((item) => inCollection(rule, item.match)).length
    );
  }, [draft, recipeItems, dishItems]);
  const foods = useMemo(
    () =>
      [...foodById.values()]
        .map((food) => ({ id: food.id, label: localizedName(food.names, language) }))
        .sort((a, b) => a.label.localeCompare(b.label, language)),
    [foodById, language],
  );
  const titles = new Map(recipeItems.map(({ recipe }) => [recipe.id, recipe.title]));

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: t(id ? 'mine.edit' : 'mine.new') }} />
      <FormScroll contentContainerStyle={styles.content}>
        <StableTextInput
          label={t('mine.name')}
          value={draft.name}
          onChangeText={(name) => set({ name })}
          maxLength={NAME_MAX}
          testID="mine-name"
        />
        <Segmented
          value={draft.kind}
          onChange={(kind) => set({ kind })}
          options={[
            { value: 'rule', label: t('mine.byRule'), testID: 'mine-rule' },
            { value: 'picked', label: t('mine.byHand'), testID: 'mine-picked' },
          ]}
        />
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {t(picked ? 'mine.byHandHint' : 'mine.byRuleHint')}
        </Text>
        {picked ? (
          <View style={styles.field}>
            <Text variant="labelLarge">{t('mine.recipes')}</Text>
            <View style={styles.chips}>
              {draft.recipeIds.flatMap((recipeId) => {
                const title = titles.get(recipeId);
                return title
                  ? [
                      <Chip
                        key={recipeId}
                        compact
                        added
                        onClose={() => set({ recipeIds: toggled(draft.recipeIds, recipeId) })}
                        closeIconAccessibilityLabel={t('mine.remove', { name: title })}
                        testID={`mine-recipe-${recipeId}`}
                      >
                        {title}
                      </Chip>,
                    ]
                  : [];
              })}
              <Chip
                compact
                icon="plus"
                onPress={() => setPicking('recipe')}
                testID="mine-add-recipe"
              >
                {t('mine.add')}
              </Chip>
            </View>
          </View>
        ) : (
          <>
            <TermField
              kind="cuisine"
              label={t('mine.cuisines')}
              value={draft.cuisines}
              multiple
              onChange={(cuisines) => set({ cuisines })}
              testID="mine-cuisines"
            />
            <TermField
              kind="course"
              label={t('mine.courses')}
              value={draft.courses}
              multiple
              onChange={(courses) => set({ courses })}
              testID="mine-courses"
            />
            <View style={styles.field}>
              <Text variant="labelLarge">{t('mine.foods')}</Text>
              <View style={styles.chips}>
                {draft.ingredientIds.map((food) => (
                  <Chip
                    key={food}
                    compact
                    added
                    onClose={() => set({ ingredientIds: toggled(draft.ingredientIds, food) })}
                    closeIconAccessibilityLabel={t('mine.remove', { name: foodName(food) })}
                  >
                    {foodName(food)}
                  </Chip>
                ))}
                <Chip compact icon="plus" onPress={() => setPicking('food')} testID="mine-add-food">
                  {t('mine.add')}
                </Chip>
              </View>
            </View>
            <View style={styles.field}>
              <Text variant="labelLarge">{t('mine.time')}</Text>
              <View style={styles.chips}>
                {MINUTES.map((minutes) => (
                  <Chip
                    key={minutes}
                    compact
                    selected={draft.maxMinutes === minutes}
                    onPress={() =>
                      set({ maxMinutes: draft.maxMinutes === minutes ? null : minutes })
                    }
                    testID={`mine-minutes-${minutes}`}
                  >
                    {t('mine.minutes', { count: minutes })}
                  </Chip>
                ))}
              </View>
            </View>
            <View style={styles.field}>
              <Text variant="labelLarge">{t('mine.diets')}</Text>
              <View style={styles.chips}>
                {rules.map((rule) => (
                  <Chip
                    key={rule.id}
                    compact
                    selected={draft.dietIds.includes(rule.id)}
                    onPress={() => set({ dietIds: toggled(draft.dietIds, rule.id) })}
                    testID={`mine-diet-${rule.id}`}
                  >
                    {localizedName(rule.names, language)}
                  </Chip>
                ))}
              </View>
            </View>
          </>
        )}
      </FormScroll>
      <BottomBar>
        <Text variant="bodyMedium" style={styles.count} testID="mine-count">
          {isEmpty ? t('mine.empty') : t('dishCount', { count })}
        </Text>
        <Button
          mode="contained"
          disabled={isEmpty || !draft.name.trim()}
          onPress={() => {
            const savedId = mutate((db) => saveMyCollection(db, stored?.id ?? null, draft));
            // A new one would otherwise be out of sight.
            if (!stored) togglePin(savedId);
            setSaved(true);
          }}
          testID="mine-save"
        >
          {t('mine.save')}
        </Button>
      </BottomBar>
      <LeaveQuestion active={changed && !saved} body={t('mine.leave')} />
      {picking === 'food' ? (
        <PickDialog
          title={t('mine.foods')}
          options={foods.filter((food) => !draft.ingredientIds.includes(food.id))}
          value={null}
          onPick={(food) => {
            if (food) set({ ingredientIds: [...draft.ingredientIds, food] });
          }}
          onDismiss={() => setPicking(null)}
        />
      ) : null}
      {picking === 'recipe' ? (
        <PickDialog
          title={t('mine.recipes')}
          options={recipeItems
            .filter(({ recipe }) => !draft.recipeIds.includes(recipe.id))
            .map(({ recipe }) => recipeOption(recipe))}
          value={null}
          onPick={(recipeId) => {
            if (recipeId) set({ recipeIds: [...draft.recipeIds, recipeId] });
          }}
          onDismiss={() => setPicking(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
  field: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  count: { flex: 1 },
});
