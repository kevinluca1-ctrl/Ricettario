import { Stack, useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm, type Path } from 'react-hook-form';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  Button,
  Chip,
  Dialog,
  HelperText,
  Portal,
  Surface,
  Text,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { DIFFICULTIES } from '@/db/schema/types';
import { OriginField, ThemeField } from '@/features/atlas/components/AtlasFields';
import { radius, spacing } from '@/theme';
import { ingredientLineParts, parseQuantity } from '../format';
import {
  fromFormValues,
  type GroupFormItem,
  type IngredientFormItem,
  type IngredientFormRow,
  type RecipeFormField,
  type RecipeFormValues,
  type StepFormRow,
} from '../form';
import type { RecipeInput } from '../schema';
import { useRecipeFormat } from '../useRecipeFormat';
import { EquipmentEditor } from './Equipment';
import { GroupDialog } from './GroupDialog';
import { IngredientDialog } from './IngredientDialog';
import { ReorderSheet } from './ReorderSheet';
import { StepDialog } from './StepDialog';
import { TermField } from './TermPicker';

type Props = {
  initialValues: RecipeFormValues;
  /** Persist the recipe and navigate away. Called once, after the leave guard is off. */
  onSubmit: (input: RecipeInput) => void;
};

/** Translated error text for an error key from the form conversion. */
function useErrorText() {
  const { t } = useTranslation('recipes');
  return (key: string | undefined) =>
    key
      ? t(key as 'validation.required', { defaultValue: t('validation.invalidValue') })
      : undefined;
}

export function RecipeForm({ initialValues, onSubmit }: Props) {
  const { t } = useTranslation('recipes');
  const { t: tAtlas } = useTranslation('atlas');
  const theme = useTheme();
  const errorText = useErrorText();
  const navigation = useNavigation();
  // Set once the form is valid; saving happens in an effect so the leave guard is off by then.
  const [saved, setSaved] = useState<RecipeInput | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  const {
    control,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors, isDirty },
  } = useForm<RecipeFormValues>({ defaultValues: initialValues });

  // Ask before leaving with unsaved changes. The navigation action is kept until
  // the user decides; "Discard" first turns the guard off, then leaves in an
  // effect, otherwise the guard would catch the same action again.
  type LeaveAction = Parameters<typeof navigation.dispatch>[0];
  const [pendingLeave, setPendingLeave] = useState<LeaveAction | null>(null);
  const [discarding, setDiscarding] = useState<LeaveAction | null>(null);
  usePreventRemove(isDirty && !saved && !discarding, ({ data }) => {
    setPendingLeave(data.action);
  });

  useEffect(() => {
    if (discarding) navigation.dispatch(discarding);
  }, [discarding, navigation]);

  useEffect(() => {
    if (saved) onSubmit(saved);
  }, [saved, onSubmit]);

  const submit = handleSubmit((values) => {
    clearErrors();
    const result = fromFormValues(values);
    if (!result.ok) {
      setSaveFailed(true);
      for (const [field, message] of Object.entries(result.errors)) {
        setError(field as Path<RecipeFormValues>, { type: 'validate', message });
      }
      return;
    }
    setSaveFailed(false);
    setSaved(result.input);
  });

  const fieldError = (field: RecipeFormField) => errorText(errors[field]?.message);

  const textField = (
    name: Extract<RecipeFormField, keyof RecipeFormValues>,
    label: string,
    options: {
      multiline?: boolean;
      keyboardType?: 'decimal-pad' | 'number-pad';
      style?: object;
    } = {},
  ) => (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const message = fieldError(name);
        return (
          <View style={options.style}>
            <StableTextInput
              mode="outlined"
              label={label}
              value={field.value as string}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              multiline={options.multiline}
              keyboardType={options.keyboardType}
              error={!!message}
              testID={`field-${name}`}
            />
            {message ? <HelperText type="error">{message}</HelperText> : null}
          </View>
        );
      }}
    />
  );

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Button mode="contained-tonal" onPress={() => void submit()} testID="save-recipe">
              {t('form.save')}
            </Button>
          ),
        }}
      />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {saveFailed ? (
          <Surface
            style={[styles.banner, { backgroundColor: theme.colors.errorContainer }]}
            elevation={0}
          >
            <Text style={{ color: theme.colors.onErrorContainer }}>{t('form.saveError')}</Text>
          </Surface>
        ) : null}

        <Text variant="titleMedium">{t('form.sections.basics')}</Text>
        {textField('title', t('form.fields.title'))}
        {textField('description', t('form.fields.description'), { multiline: true })}
        <View style={styles.row}>
          {textField('servings', t('form.fields.servings'), {
            keyboardType: 'decimal-pad',
            style: styles.flex,
          })}
          {textField('yieldNote', t('form.fields.yieldNote'), { style: styles.flex2 })}
        </View>
        <View style={styles.row}>
          {textField('prepMin', t('form.fields.prepMin'), {
            keyboardType: 'number-pad',
            style: styles.flex,
          })}
          {textField('cookMin', t('form.fields.cookMin'), {
            keyboardType: 'number-pad',
            style: styles.flex,
          })}
          {textField('restMin', t('form.fields.restMin'), {
            keyboardType: 'number-pad',
            style: styles.flex,
          })}
        </View>

        <Controller
          control={control}
          name="difficulty"
          render={({ field }) => (
            <View style={styles.gapSm}>
              <Text variant="labelLarge">{t('form.fields.difficulty')}</Text>
              <View style={styles.chips}>
                {DIFFICULTIES.map((level) => (
                  <Chip
                    key={level}
                    selected={field.value === level}
                    showSelectedOverlay
                    onPress={() => field.onChange(field.value === level ? null : level)}
                  >
                    {t(`difficulty.${level}`)}
                  </Chip>
                ))}
              </View>
            </View>
          )}
        />

        <Controller
          control={control}
          name="course"
          render={({ field }) => (
            <TermField
              kind="course"
              label={t('form.fields.course')}
              value={field.value ? [field.value] : []}
              onChange={(ids) => field.onChange(ids[0] ?? '')}
              testID="pick-course"
            />
          )}
        />
        <Controller
          control={control}
          name="cuisine"
          render={({ field }) => (
            <TermField
              kind="cuisine"
              label={t('form.fields.cuisine')}
              value={field.value ? [field.value] : []}
              onChange={(ids) => field.onChange(ids[0] ?? '')}
              testID="pick-cuisine"
            />
          )}
        />
        <Controller
          control={control}
          name="tags"
          render={({ field }) => (
            <TermField
              kind="tag"
              multiple
              label={t('form.fields.tags')}
              value={field.value}
              onChange={field.onChange}
              testID="pick-tags"
            />
          )}
        />

        <Text variant="titleMedium" style={styles.sectionTitle}>
          {tAtlas('origin.section')}
        </Text>
        <Controller
          control={control}
          name="origins"
          render={({ field }) => <OriginField value={field.value} onChange={field.onChange} />}
        />
        <Controller
          control={control}
          name="themeIds"
          render={({ field }) => <ThemeField value={field.value} onChange={field.onChange} />}
        />

        <Controller
          control={control}
          name="ingredients"
          render={({ field }) => (
            <IngredientEditor
              rows={field.value}
              onChange={field.onChange}
              error={fieldError('ingredients')}
            />
          )}
        />

        <Text variant="titleMedium" style={styles.sectionTitle}>
          {t('form.sections.equipment')}
        </Text>
        <Controller
          control={control}
          name="appliances"
          render={({ field }) => <EquipmentEditor value={field.value} onChange={field.onChange} />}
        />

        <Controller
          control={control}
          name="steps"
          render={({ field }) => (
            <StepEditor steps={field.value} onChange={field.onChange} error={fieldError('steps')} />
          )}
        />

        <Text variant="titleMedium" style={styles.sectionTitle}>
          {t('form.sections.extra')}
        </Text>
        {textField('notes', t('form.fields.notes'), { multiline: true })}
        {textField('dishLocalName', t('form.fields.dishLocalName'))}
        {textField('sourceAttribution', t('form.fields.sourceAttribution'))}
      </ScrollView>

      <Portal>
        <Dialog visible={pendingLeave !== null} onDismiss={() => setPendingLeave(null)}>
          <Dialog.Title>{t('form.discardTitle')}</Dialog.Title>
          <Dialog.Content>
            <Text variant="bodyMedium">{t('form.discardBody')}</Text>
          </Dialog.Content>
          <Dialog.Actions>
            <Button onPress={() => setPendingLeave(null)}>{t('form.keepEditing')}</Button>
            <Button
              textColor={theme.colors.error}
              onPress={() => {
                setDiscarding(pendingLeave);
                setPendingLeave(null);
              }}
              testID="discard-changes"
            >
              {t('form.discard')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </>
  );
}

// ---------- Ingredient and step lists ----------
// Plain lists: they scroll with the form. Reordering happens in ReorderSheet.

type IngredientEditing =
  | { kind: 'ingredient'; index: number | null; item: IngredientFormItem | null }
  | { kind: 'group'; index: number | null; item: GroupFormItem | null }
  | null;

function useIngredientLabel() {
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
        unitLabel,
        optionalLabel: t('detail.optional'),
        alternativesLabel: (list) => t('detail.alternatives', { list }),
      },
    );
    return (
      <Text variant="bodyLarge" numberOfLines={2}>
        {parts.amount ? <Text style={styles.bold}>{`${parts.amount} `}</Text> : null}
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

function SectionHeader({
  title,
  canReorder,
  onReorder,
  testID,
}: {
  title: string;
  canReorder: boolean;
  onReorder: () => void;
  testID: string;
}) {
  const { t } = useTranslation('recipes');
  return (
    <View style={styles.sectionHeader}>
      <Text variant="titleMedium" style={[styles.sectionTitle, styles.flex]}>
        {title}
      </Text>
      {canReorder ? (
        <Button compact icon="swap-vertical" onPress={onReorder} testID={testID}>
          {t('form.reorder')}
        </Button>
      ) : null}
    </View>
  );
}

function IngredientEditor({
  rows,
  onChange,
  error,
}: {
  rows: IngredientFormRow[];
  onChange: (rows: IngredientFormRow[]) => void;
  error: string | undefined;
}) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const label = useIngredientLabel();
  const [editing, setEditing] = useState<IngredientEditing>(null);
  const [reordering, setReordering] = useState(false);

  const saveRow = (row: IngredientFormRow) => {
    if (editing?.index === null || editing === null) onChange([...rows, row]);
    else onChange(rows.map((current, i) => (i === editing.index ? row : current)));
    setEditing(null);
  };
  const removeRow = () => {
    if (editing && editing.index !== null) onChange(rows.filter((_, i) => i !== editing.index));
    setEditing(null);
  };

  return (
    <View style={styles.gapSm}>
      <SectionHeader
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
            onPress={() =>
              setEditing(
                item.kind === 'group'
                  ? { kind: 'group', index, item }
                  : { kind: 'ingredient', index, item },
              )
            }
            style={[styles.listRow, { backgroundColor: theme.colors.surface }]}
            testID={`ingredient-row-${index}`}
          >
            {label(item)}
          </Pressable>
        ))
      )}
      {error ? <HelperText type="error">{error}</HelperText> : null}
      <View style={styles.chips}>
        <Button
          mode="outlined"
          icon="plus"
          testID="add-ingredient"
          onPress={() => setEditing({ kind: 'ingredient', index: null, item: null })}
        >
          {t('form.addIngredient')}
        </Button>
        <Button
          mode="outlined"
          icon="format-list-group"
          testID="add-group"
          onPress={() => setEditing({ kind: 'group', index: null, item: null })}
        >
          {t('form.addGroup')}
        </Button>
      </View>

      <IngredientDialog
        item={editing?.kind === 'ingredient' ? editing.item : undefined}
        onDismiss={() => setEditing(null)}
        onSave={saveRow}
        onRemove={editing?.index != null ? removeRow : undefined}
      />
      <GroupDialog
        group={editing?.kind === 'group' ? editing.item : undefined}
        onDismiss={() => setEditing(null)}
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

function StepEditor({
  steps,
  onChange,
  error,
}: {
  steps: StepFormRow[];
  onChange: (steps: StepFormRow[]) => void;
  error: string | undefined;
}) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [editing, setEditing] = useState<{ index: number | null; step: StepFormRow | null } | null>(
    null,
  );
  const [reordering, setReordering] = useState(false);

  const save = (step: StepFormRow) => {
    if (!editing || editing.index === null) onChange([...steps, step]);
    else onChange(steps.map((current, i) => (i === editing.index ? step : current)));
    setEditing(null);
  };
  const remove = () => {
    if (editing && editing.index !== null) onChange(steps.filter((_, i) => i !== editing.index));
    setEditing(null);
  };

  const stepLabel = (item: StepFormRow, index: number) => {
    const extras = [
      item.temperature ? t('detail.temperature', { value: item.temperature }) : null,
      item.minutes ? t('time.minutes', { minutes: item.minutes }) : null,
    ].filter(Boolean);
    return (
      <View style={styles.stepLabel}>
        <Text variant="bodyLarge" numberOfLines={3}>
          <Text style={styles.bold}>{`${index + 1}. `}</Text>
          {item.text}
        </Text>
        {extras.length > 0 ? (
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {extras.join(' · ')}
          </Text>
        ) : null}
      </View>
    );
  };

  return (
    <View style={styles.gapSm}>
      <SectionHeader
        title={t('form.sections.steps')}
        canReorder={steps.length > 1}
        onReorder={() => setReordering(true)}
        testID="reorder-steps"
      />
      {steps.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {t('form.emptySteps')}
        </Text>
      ) : (
        steps.map((item, index) => (
          <Pressable
            key={item.key}
            onPress={() => setEditing({ index, step: item })}
            style={[styles.listRow, { backgroundColor: theme.colors.surface }]}
            testID={`step-row-${index}`}
          >
            {stepLabel(item, index)}
          </Pressable>
        ))
      )}
      {error ? <HelperText type="error">{error}</HelperText> : null}
      <View style={styles.chips}>
        <Button
          mode="outlined"
          icon="plus"
          testID="add-step"
          onPress={() => setEditing({ index: null, step: null })}
        >
          {t('form.addStep')}
        </Button>
      </View>
      <StepDialog
        step={editing ? editing.step : undefined}
        onDismiss={() => setEditing(null)}
        onSave={save}
        onRemove={editing?.index != null ? remove : undefined}
      />
      {reordering ? (
        <ReorderSheet
          title={t('form.sections.steps')}
          items={steps}
          keyOf={(step) => step.key}
          renderLabel={(step, index) => stepLabel(step, index)}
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

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  banner: { padding: spacing.md, borderRadius: radius.md },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  flex: { flex: 1 },
  flex2: { flex: 2 },
  gapSm: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sectionTitle: { marginTop: spacing.sm },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.sm,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center' },
  stepLabel: { gap: 2 },
  bold: { fontWeight: '700' },
});
