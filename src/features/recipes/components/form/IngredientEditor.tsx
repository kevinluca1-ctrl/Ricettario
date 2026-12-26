// Ingredient list of the recipe form. A plain list: it scrolls with the form;
// reordering happens in ReorderSheet.
import { useCallback, useState } from 'react';
import { Pressable, View } from 'react-native';
import { Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { ingredientLineParts, parseQuantity } from '../../format';
import {
  withRow,
  type GroupFormItem,
  type IngredientFormItem,
  type IngredientFormRow,
} from '../../form';
import { useRecipeFormat } from '../../useRecipeFormat';
import { GroupDialog } from '../GroupDialog';
import { IngredientDialog } from '../IngredientDialog';
import { ReorderSheet } from '../ReorderSheet';
import { SuggestIngredientsDialog } from '../SuggestIngredientsDialog';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useAiPaused } from '@/features/guide/store';
import type { Language } from '@/i18n/languages';
import { FormSectionHeader, formStyles } from './FormSection';

type IngredientEditing =
  | { kind: 'ingredient'; index: number | null; item: IngredientFormItem | null }
  | { kind: 'group'; index: number | null; item: GroupFormItem | null }
  | null;

function useIngredientLabel(written: Language | undefined) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language, unitLabel } = useRecipeFormat();
  return function renderIngredientLabel(item: IngredientFormRow) {
    if (item.kind === 'group') {
      return (
        <Text variant="titleSmall" style={{ color: theme.colors.secondary }}>
          {t('form.group', { label: item.label })}
        </Text>
      );
    }
    const quantity = parseQuantity(item.quantity);
    const parts = ingredientLineParts(
      {
        rawText: item.rawText,
        quantity: quantity.ok ? quantity.value : null,
        unit: item.unit,
        preparation: item.preparation || null,
        optional: item.optional,
        alternatives: item.alternatives,
      },
      {
        language,
        written,
        unitLabel,
        optionalLabel: t('detail.optional'),
        alternativesLabel: (list) => t('detail.alternatives', { list }),
      },
    );
    return (
      <Text variant="bodyLarge" numberOfLines={2}>
        {parts.amount ? <Text style={formStyles.bold}>{`${parts.amount} `}</Text> : null}
        {parts.name}
        {parts.notes.length > 0 ? (
          <Text
            style={{ color: theme.colors.onSurfaceVariant }}
          >{`, ${parts.notes.join(', ')}`}</Text>
        ) : null}
      </Text>
    );
  };
}

export function IngredientEditor({
  rows,
  onChange,
  onTyping,
  error,
  servings,
  title,
  stepTexts,
  language,
}: {
  rows: IngredientFormRow[];
  onChange: (rows: IngredientFormRow[]) => void;
  /** The list with the ingredient of the open window in it; null when no window is open. */
  onTyping: (rows: IngredientFormRow[] | null) => void;
  error: string | undefined;
  /** Current servings of the recipe, or null while the field is empty or invalid. */
  servings: number | null;
  /** For "Suggest ingredients with AI": what the model is told about the dish. */
  title: string;
  stepTexts: string[];
  /** Language the recipe is written in. */
  language: Language;
}) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const label = useIngredientLabel(language);
  const [editing, setEditing] = useState<IngredientEditing>(null);
  const [reordering, setReordering] = useState(false);
  const aiPaused = useAiPaused();
  const [suggesting, setSuggesting] = useState(false);

  const close = () => {
    onTyping(null);
    setEditing(null);
  };
  const at = editing?.index ?? null;
  const saveRow = (row: IngredientFormRow) => {
    onChange(withRow(rows, at, row));
    close();
  };
  const removeRow = () => {
    if (at !== null) onChange(rows.filter((_, i) => i !== at));
    close();
  };
  const typing = useCallback(
    (row: IngredientFormItem) => onTyping(row.rawText.trim() ? withRow(rows, at, row) : null),
    [at, onTyping, rows],
  );

  return (
    <View style={formStyles.gapSm}>
      <FormSectionHeader
        title={t('form.sections.ingredients')}
        canReorder={rows.length > 1}
        onReorder={() => setReordering(true)}
        testID="reorder-ingredients"
      />
      {rows.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {t('form.emptyIngredients')}
        </Text>
      ) : (
        rows.map((item, index) => (
          <Pressable
            key={item.key}
            accessibilityRole="button"
            onPress={() =>
              setEditing(
                item.kind === 'group'
                  ? { kind: 'group', index, item }
                  : { kind: 'ingredient', index, item },
              )
            }
            style={[formStyles.listRow, { backgroundColor: theme.colors.surface }]}
            testID={`ingredient-row-${index}`}
          >
            {label(item)}
          </Pressable>
        ))
      )}
      {error ? <HelperText type="error">{error}</HelperText> : null}
      <View style={formStyles.chips}>
        <GuideTarget at={['recipe.ingredient', 'recipe.more']} shape="pill">
          <Button
            mode="outlined"
            icon="plus"
            testID="add-ingredient"
            onPress={() => setEditing({ kind: 'ingredient', index: null, item: null })}
          >
            {t('form.addIngredient')}
          </Button>
        </GuideTarget>
        <Button
          mode="outlined"
          icon="format-list-group"
          testID="add-group"
          onPress={() => setEditing({ kind: 'group', index: null, item: null })}
        >
          {t('form.addGroup')}
        </Button>
        {rows.length > 0 && !aiPaused ? (
          <Button
            mode="outlined"
            icon="creation-outline"
            testID="suggest-ingredients"
            onPress={() => setSuggesting(true)}
          >
            {t('suggestIngredients.button')}
          </Button>
        ) : null}
      </View>
      <SuggestIngredientsDialog
        visible={suggesting}
        title={title}
        servings={servings}
        steps={stepTexts}
        existing={rows.flatMap((row) => (row.kind === 'ingredient' ? [row.rawText] : []))}
        language={language}
        onAdd={(added) => onChange([...rows, ...added])}
        onDismiss={() => setSuggesting(false)}
      />

      <IngredientDialog
        item={editing?.kind === 'ingredient' ? editing.item : undefined}
        onDismiss={close}
        onSave={saveRow}
        onTyping={typing}
        onRemove={editing?.index != null ? removeRow : undefined}
        servings={servings}
        language={language}
      />
      <GroupDialog
        group={editing?.kind === 'group' ? editing.item : undefined}
        onDismiss={close}
        onSave={saveRow}
        onRemove={editing?.index != null ? removeRow : undefined}
      />
      {reordering ? (
        <ReorderSheet
          title={t('form.sections.ingredients')}
          items={rows}
          keyOf={(row) => row.key}
          renderLabel={(row) => label(row)}
          onCancel={() => setReordering(false)}
          onDone={(next) => {
            onChange(next);
            setReordering(false);
          }}
        />
      ) : null}
    </View>
  );
}
