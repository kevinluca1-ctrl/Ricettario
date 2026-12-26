import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Menu, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { useCatalogQuery } from '@/db/DatabaseProvider';
import { listIngredients, matchIngredients } from '@/db/repositories/ingredients';
import { foodResolver } from '@/db/repositories/spellings';
import {
  IngredientUsageHints,
  useIngredientUsage,
} from '@/features/suggestions/components/IngredientUsageHints';
import { GuideHint } from '@/features/guide/GuideHint';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useGuideFact } from '@/features/guide/store';
import { FoodSuggestionList } from '@/features/ingredients/FoodSuggestionList';
import { tidyText } from '@/lib/tidyText';
import { radius, spacing } from '@/theme';
import { Check, Chip, RevealScroll, Segmented, SwitchRow } from '@/ui';
import { parseQuantity, quantityToInput } from '../format';
import { emptyIngredient, type IngredientFormItem } from '../form';
import { isUnitCode, UNIT_GROUPS, type UnitGroup } from '../units';
import type { Language } from '@/i18n/languages';
import { useRecipeFormat } from '../useRecipeFormat';
import { EditDialogActions } from './form/EditDialogActions';
import { FractionChips, QuantityInput } from './QuantityInput';

/** "To taste" is set through the unit, so it is not offered here. */
const SCALING_CHOICES = ['linear', 'sublinear', 'fixed'] as const;

type Props = {
  /** The row to edit, or null to add a new one. Undefined hides the dialog. */
  item: IngredientFormItem | null | undefined;
  onDismiss: () => void;
  onSave: (item: IngredientFormItem) => void;
  /** The row as it stands while the window is open, so the draft of the form has it too. */
  onTyping?: (item: IngredientFormItem) => void;
  onRemove?: () => void;
  /** Servings of the recipe, to suggest a usual amount for linked ingredients. */
  servings?: number | null;
  /** Language the recipe is written in: foods are offered and written in it. */
  language?: Language;
};

export function IngredientDialog({ item, ...rest }: Props) {
  if (item === undefined) return null;
  // Remount per row so the fields start from that row's values.
  return <IngredientDialogContent key={item?.key ?? 'new'} item={item} {...rest} />;
}

function IngredientDialogContent({
  item,
  onDismiss,
  onSave,
  onTyping,
  onRemove,
  servings = null,
  language: written,
}: Props & { item: IngredientFormItem | null }) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language: appLanguage, unitLabel } = useRecipeFormat();
  const language = written ?? appLanguage;
  const [start] = useState<IngredientFormItem>(() => item ?? emptyIngredient());
  const [draft, setDraft] = useState(start);
  const [unitMenuOpen, setUnitMenuOpen] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [altText, setAltText] = useState('');

  const allIngredients = useCatalogQuery('ingredients', listIngredients);
  const resolve = useCatalogQuery('foodResolver', foodResolver);
  // Read here, not in the hints: Portal content is rendered outside DatabaseProvider.
  const usage = useIngredientUsage(draft.ingredientId);
  const matches = showSuggestions
    ? matchIngredients(allIngredients, draft.rawText, language, 6)
    : [];
  // The resolver also knows other forms of a word: "Eier" is "Ei", not only "Eiernudeln".
  const meantId = showSuggestions ? resolve(draft.rawText) : null;
  const meant = matches.some((food) => food.id === meantId)
    ? undefined
    : allIngredients.find((food) => food.id === meantId);
  const suggestions = meant ? [meant, ...matches].slice(0, 6) : matches;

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

  useEffect(() => {
    if (draft !== start) onTyping?.(draft);
  }, [draft, start, onTyping]);

  useGuideFact('dialog', 'ingredient');
  useGuideFact('dialogText', draft.rawText);
  useGuideFact('dialogAmount', draft.quantity);
  useGuideFact('dialogPicked', draft.ingredientId !== null || suggestions.length === 0);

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
        <GuideHint
          inset={spacing.lg}
          at={[
            'recipe.ingredientName',
            'recipe.ingredientPick',
            'recipe.ingredientAmount',
            'recipe.ingredientKeep',
            'recipe.more',
          ]}
        />
        <Dialog.ScrollArea style={styles.scrollArea}>
          <RevealScroll contentContainerStyle={styles.content}>
            <GuideTarget at="recipe.ingredientName" shape="pill">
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
                right={
                  draft.ingredientId ? <StableTextInput.Icon icon="link-variant" /> : undefined
                }
              />
            </GuideTarget>
            {nameError ? <HelperText type="error">{t('validation.required')}</HelperText> : null}
            {suggestions.length > 0 ? (
              <GuideTarget at="recipe.ingredientPick" shape="card">
                <FoodSuggestionList
                  foods={suggestions}
                  language={language}
                  onPick={(food, name) => {
                    update({
                      // The form the user wrote stays: "3 Eier".
                      rawText: food === meant ? draft.rawText : name,
                      ingredientId: food.id,
                      unit: draft.unit ?? (food.defaultUnit as IngredientFormItem['unit']),
                    });
                    setShowSuggestions(false);
                  }}
                />
              </GuideTarget>
            ) : null}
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
                    quantity: quantityToInput(amount.quantity, amount.unit, appLanguage),
                    unit: amount.unit && isUnitCode(amount.unit) ? amount.unit : null,
                  })
                }
                onPreparation={(preparation) => update({ preparation })}
              />
            ) : null}

            <View style={styles.row}>
              <GuideTarget at="recipe.ingredientAmount" shape="pill" style={styles.quantity}>
                <QuantityInput
                  label={t('form.ingredientDialog.quantity')}
                  value={draft.quantity}
                  unit={draft.unit}
                  error={quantityError}
                  testID="ingredient-quantity"
                  onChangeText={(text) => update({ quantity: text })}
                  onFocus={() => setShowSuggestions(false)}
                />
              </GuideTarget>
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
            <FractionChips value={draft.quantity} onChange={(text) => update({ quantity: text })} />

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
            <SwitchRow
              flush
              title={t('form.ingredientDialog.optional')}
              value={draft.optional}
              onChange={(optional) => update({ optional })}
              testID="ingredient-optional"
            />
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
          </RevealScroll>
        </Dialog.ScrollArea>
        <EditDialogActions
          changed={changed}
          onRemove={onRemove}
          onDiscard={onDismiss}
          onKeep={save}
          keepTestID="ingredient-ok"
          guide={['recipe.ingredientKeep']}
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
  unitButton: { flex: 1, borderRadius: radius.full },
  unitButtonContent: { flexDirection: 'row-reverse', minHeight: 48 },
  unitMenu: { maxHeight: 380 },
  unitGroup: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, opacity: 0.7 },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  altChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
});
