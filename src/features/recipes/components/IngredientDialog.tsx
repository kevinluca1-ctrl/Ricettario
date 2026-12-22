import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Dialog,
  HelperText,
  Menu,
  Portal,
  Switch,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { useCatalogQuery } from '@/db/DatabaseProvider';
import { listIngredients, matchIngredients } from '@/db/repositories/ingredients';
import {
  IngredientUsageHints,
  useIngredientUsage,
} from '@/features/suggestions/components/IngredientUsageHints';
import { GuideHint } from '@/features/guide/GuideHint';
import { FoodSuggestionList } from '@/features/ingredients/FoodSuggestionList';
import { tidyText } from '@/lib/tidyText';
import { spacing } from '@/theme';
import { Check, Chip, Segmented } from '@/ui';
import { numberToInput, parseQuantity } from '../format';
import { emptyIngredient, type IngredientFormItem } from '../form';
import { isUnitCode, UNIT_GROUPS, type UnitGroup } from '../units';
import { useRecipeFormat } from '../useRecipeFormat';
import { EditDialogActions } from './form/EditDialogActions';

/** "To taste" is set through the unit, so it is not offered here. */
const SCALING_CHOICES = ['linear', 'sublinear', 'fixed'] as const;

type Props = {
  /** The row to edit, or null to add a new one. Undefined hides the dialog. */
  item: IngredientFormItem | null | undefined;
  onDismiss: () => void;
  onSave: (item: IngredientFormItem) => void;
  onRemove?: () => void;
  /** Servings of the recipe, to suggest a usual amount for linked ingredients. */
  servings?: number | null;
};

export function IngredientDialog({ item, onDismiss, onSave, onRemove, servings }: Props) {
  if (item === undefined) return null;
  // Remount per row so the fields start from that row's values.
  return (
    <IngredientDialogContent
      key={item?.key ?? 'new'}
      item={item}
      onDismiss={onDismiss}
      onSave={onSave}
      onRemove={onRemove}
      servings={servings}
    />
  );
}

function IngredientDialogContent({
  item,
  onDismiss,
  onSave,
  onRemove,
  servings = null,
}: Props & { item: IngredientFormItem | null }) {
  const { t } = useTranslation('recipes');
  const { t: tg } = useTranslation('guide');
  const theme = useTheme();
  const { language, unitLabel } = useRecipeFormat();
  const [start] = useState<IngredientFormItem>(() => item ?? emptyIngredient());
  const [draft, setDraft] = useState(start);
  const [unitMenuOpen, setUnitMenuOpen] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [altText, setAltText] = useState('');

  const allIngredients = useCatalogQuery('ingredients', listIngredients);
  // Read here, not in the hints: Portal content is rendered outside DatabaseProvider.
  const usage = useIngredientUsage(draft.ingredientId);
  const suggestions = showSuggestions
    ? matchIngredients(allIngredients, draft.rawText, language, 6)
    : [];

  const altSuggestions = matchIngredients(allIngredients, altText, language, 5).filter(
    (candidate) =>
      candidate.id !== draft.ingredientId &&
      !draft.alternatives.some((alt) => alt.ingredientId === candidate.id),
  );
  const addAlternative = (rawText: string, ingredientId: string | null) => {
    const clean = rawText.trim();
    if (!clean) return;
    const duplicate = draft.alternatives.some(
      (alt) => alt.rawText.toLowerCase() === clean.toLowerCase(),
    );
    if (!duplicate) {
      setDraft((current) => ({
        ...current,
        alternatives: [...current.alternatives, { ingredientId, rawText: clean }],
      }));
    }
    setAltText('');
  };

  const quantity = parseQuantity(draft.quantity);
  const nameError = submitted && draft.rawText.trim() === '';
  const quantityError = !quantity.ok;
  const update = (patch: Partial<IngredientFormItem>) =>
    setDraft((current) => ({ ...current, ...patch }));

  // A tap beside the window or the back button keeps what was entered.
  const changed = altText.trim() !== '' || JSON.stringify(draft) !== JSON.stringify(start);
  const save = () => {
    setSubmitted(true);
    if (draft.rawText.trim() === '' || !quantity.ok) return;
    // Text typed in the alternatives field but not yet added still counts.
    const pending = tidyText(altText);
    const alternatives =
      pending && !draft.alternatives.some((alt) => alt.rawText === pending)
        ? [...draft.alternatives, { ingredientId: null, rawText: pending }]
        : draft.alternatives;
    onSave({
      ...draft,
      rawText: tidyText(draft.rawText),
      preparation: tidyText(draft.preparation),
      alternatives,
    });
  };

  return (
    <Portal>
      <Dialog visible onDismiss={changed ? save : onDismiss} style={styles.dialog}>
        <Dialog.Title>
          {item ? t('form.ingredientDialog.editTitle') : t('form.ingredientDialog.addTitle')}
        </Dialog.Title>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <GuideHint chapter="recipe" step="ingredient">
              {tg('chapters.recipe.hints.ingredient')}
            </GuideHint>
            <StableTextInput
              label={t('form.ingredientDialog.name')}
              value={draft.rawText}
              autoFocus={!item}
              error={nameError}
              testID="ingredient-name"
              onChangeText={(rawText) => {
                // Typing a different name drops the link to the canonical ingredient.
                update({ rawText, ingredientId: null });
                setShowSuggestions(true);
              }}
              right={draft.ingredientId ? <StableTextInput.Icon icon="link-variant" /> : undefined}
            />
            {nameError ? <HelperText type="error">{t('validation.required')}</HelperText> : null}
            <FoodSuggestionList
              foods={suggestions}
              language={language}
              onPick={(food, name) => {
                update({
                  rawText: name,
                  ingredientId: food.id,
                  unit: draft.unit ?? (food.defaultUnit as IngredientFormItem['unit']),
                });
                setShowSuggestions(false);
              }}
            />
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {draft.ingredientId
                ? t('form.ingredientDialog.linked')
                : t('form.ingredientDialog.notLinked')}
            </Text>
            {draft.ingredientId && !showSuggestions ? (
              <IngredientUsageHints
                usage={usage}
                servings={servings}
                offerAmount={draft.quantity.trim() === ''}
                offerPreparation={draft.preparation.trim() === ''}
                onAmount={(amount) =>
                  update({
                    quantity: numberToInput(amount.quantity, language),
                    unit: amount.unit && isUnitCode(amount.unit) ? amount.unit : null,
                  })
                }
                onPreparation={(preparation) => update({ preparation })}
              />
            ) : null}

            <View style={styles.row}>
              <StableTextInput
                label={t('form.ingredientDialog.quantity')}
                value={draft.quantity}
                keyboardType="decimal-pad"
                error={quantityError}
                style={styles.quantity}
                testID="ingredient-quantity"
                onChangeText={(text) => update({ quantity: text })}
                onFocus={() => setShowSuggestions(false)}
              />
              <Menu
                visible={unitMenuOpen}
                onDismiss={() => setUnitMenuOpen(false)}
                anchor={
                  <Button
                    mode="outlined"
                    icon="chevron-down"
                    contentStyle={styles.unitButtonContent}
                    style={styles.unitButton}
                    onPress={() => setUnitMenuOpen(true)}
                    testID="ingredient-unit"
                  >
                    {draft.unit ? unitLabel(draft.unit, 2) : t('form.ingredientDialog.unit')}
                  </Button>
                }
              >
                <ScrollView style={styles.unitMenu} keyboardShouldPersistTaps="handled">
                  <Menu.Item
                    title={t('form.ingredientDialog.noUnit')}
                    onPress={() => {
                      update({ unit: null });
                      setUnitMenuOpen(false);
                    }}
                  />
                  {(Object.keys(UNIT_GROUPS) as UnitGroup[]).map((group) => (
                    <View key={group}>
                      <Text variant="labelSmall" style={styles.unitGroup}>
                        {t(`unitGroups.${group}`)}
                      </Text>
                      {UNIT_GROUPS[group].map((code) => (
                        <Menu.Item
                          key={code}
                          title={t(`unitNames.${code}`)}
                          leadingIcon={draft.unit === code ? 'check' : undefined}
                          onPress={() => {
                            update({ unit: code });
                            setUnitMenuOpen(false);
                          }}
                          testID={`unit-${code}`}
                        />
                      ))}
                    </View>
                  ))}
                </ScrollView>
              </Menu>
            </View>
            {quantityError ? (
              <HelperText type="error">{t('validation.invalidNumber')}</HelperText>
            ) : null}

            <StableTextInput
              label={t('form.ingredientDialog.preparation')}
              value={draft.preparation}
              onChangeText={(text) => update({ preparation: text })}
              onFocus={() => setShowSuggestions(false)}
            />
            <Text variant="labelLarge">{t('form.ingredientDialog.alternatives')}</Text>
            {draft.alternatives.length > 0 ? (
              <View style={styles.altChips}>
                {draft.alternatives.map((alt) => (
                  <Chip
                    key={alt.rawText}
                    compact
                    icon={alt.ingredientId ? 'link-variant' : undefined}
                    onClose={() =>
                      update({
                        alternatives: draft.alternatives.filter((other) => other !== alt),
                      })
                    }
                  >
                    {alt.rawText}
                  </Chip>
                ))}
              </View>
            ) : null}
            <StableTextInput
              label={t('form.ingredientDialog.addAlternative')}
              value={altText}
              onChangeText={setAltText}
              onFocus={() => setShowSuggestions(false)}
              onSubmitEditing={() => addAlternative(altText, null)}
              right={
                altText.trim() ? (
                  <StableTextInput.Icon icon="plus" onPress={() => addAlternative(altText, null)} />
                ) : undefined
              }
              testID="ingredient-alternative"
            />
            {altText.trim().length >= 2 ? (
              <FoodSuggestionList
                foods={altSuggestions}
                language={language}
                onPick={(food, name) => addAlternative(name, food.id)}
              />
            ) : null}

            <Text variant="labelLarge">{t('form.ingredientDialog.scaling.label')}</Text>
            <Segmented
              value={draft.scalingRule === 'to_taste' ? 'linear' : draft.scalingRule}
              onChange={(scalingRule) => update({ scalingRule })}
              options={SCALING_CHOICES.map((rule) => ({
                value: rule,
                label: t(`form.ingredientDialog.scaling.${rule}`),
              }))}
            />
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {t(
                `form.ingredientDialog.scaling.${draft.scalingRule === 'to_taste' ? 'linear' : draft.scalingRule}Hint`,
              )}
            </Text>
            <View style={styles.switchRow}>
              <Text variant="bodyLarge" style={styles.flex}>
                {t('form.ingredientDialog.optional')}
              </Text>
              <Switch value={draft.optional} onValueChange={(optional) => update({ optional })} />
            </View>
            {draft.optional ? (
              <View style={styles.switchRow}>
                <Check
                  label={t('form.ingredientDialog.includeInNutrition')}
                  checked={draft.includeInNutrition}
                  onPress={() => update({ includeInNutrition: !draft.includeInNutrition })}
                  testID="include-in-nutrition"
                />
                <Text
                  variant="bodyMedium"
                  style={styles.flex}
                  onPress={() => update({ includeInNutrition: !draft.includeInNutrition })}
                >
                  {t('form.ingredientDialog.includeInNutrition')}
                </Text>
              </View>
            ) : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <EditDialogActions
          changed={changed}
          onRemove={onRemove}
          onDiscard={onDismiss}
          onKeep={save}
          keepTestID="ingredient-ok"
        />
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '90%' },
  scrollArea: { paddingHorizontal: 0 },
  content: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  quantity: { flex: 1 },
  unitButton: { flex: 1, borderRadius: 4 },
  unitButtonContent: { flexDirection: 'row-reverse', minHeight: 48 },
  unitMenu: { maxHeight: 380 },
  unitGroup: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, opacity: 0.7 },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  altChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
