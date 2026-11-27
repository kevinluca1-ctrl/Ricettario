import { Stack, useNavigation, usePreventRemove } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm, type Path } from 'react-hook-form';
import { Pressable, StyleSheet, View } from 'react-native';
import {
  NestableDraggableFlatList,
  NestableScrollContainer,
  ScaleDecorator,
  type RenderItemParams,
} from 'react-native-draggable-flatlist';
import {
  Button,
  Chip,
  Dialog,
  HelperText,
  Icon,
  Portal,
  Surface,
  Text,
  TextInput,
  useTheme,
} from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { listRecipeFacets } from '@/db/repositories/recipes';
import { DIFFICULTIES } from '@/db/schema/types';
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
import { GroupDialog } from './GroupDialog';
import { IngredientDialog } from './IngredientDialog';
import { StepDialog } from './StepDialog';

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
  const theme = useTheme();
  const errorText = useErrorText();
  const navigation = useNavigation();
  const facets = useDbQuery(listRecipeFacets);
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

  // Ask before leaving with unsaved changes.
  const [pendingLeave, setPendingLeave] = useState<(() => void) | null>(null);
  usePreventRemove(isDirty && !saved, ({ data }) => {
    setPendingLeave(() => () => navigation.dispatch(data.action));
  });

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
            <TextInput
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
      <NestableScrollContainer
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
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
          name="cuisine"
          render={({ field }) => (
            <SuggestionInput
              label={t('form.fields.cuisine')}
              value={field.value}
              onChange={field.onChange}
              suggestions={facets.cuisines}
            />
          )}
        />
        <Controller
          control={control}
          name="course"
          render={({ field }) => (
            <SuggestionInput
              label={t('form.fields.course')}
              value={field.value}
              onChange={field.onChange}
              suggestions={facets.courses}
            />
          )}
        />
        <Controller
          control={control}
          name="tags"
          render={({ field }) => (
            <TagInput value={field.value} onChange={field.onChange} suggestions={facets.tags} />
          )}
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
      </NestableScrollContainer>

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
                const leave = pendingLeave;
                setPendingLeave(null);
                leave?.();
              }}
            >
              {t('form.discard')}
            </Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </>
  );
}

// ---------- Small inputs ----------

function SuggestionInput({
  label,
  value,
  onChange,
  suggestions,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  suggestions: string[];
}) {
  const needle = value.trim().toLowerCase();
  const matches = suggestions
    .filter((s) => s.toLowerCase() !== needle && s.toLowerCase().startsWith(needle))
    .slice(0, 8);
  return (
    <View style={styles.gapSm}>
      <TextInput mode="outlined" label={label} value={value} onChangeText={onChange} />
      {matches.length > 0 ? (
        <View style={styles.chips}>
          {matches.map((suggestion) => (
            <Chip key={suggestion} compact mode="outlined" onPress={() => onChange(suggestion)}>
              {suggestion}
            </Chip>
          ))}
        </View>
      ) : null}
    </View>
  );
}

function TagInput({
  value,
  onChange,
  suggestions,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions: string[];
}) {
  const { t } = useTranslation('recipes');
  const [text, setText] = useState('');
  const add = (tag: string) => {
    const clean = tag.trim();
    if (clean && !value.includes(clean)) onChange([...value, clean]);
    setText('');
  };
  const needle = text.trim().toLowerCase();
  const unused = suggestions
    .filter((s) => !value.includes(s) && s.toLowerCase().startsWith(needle))
    .slice(0, 10);

  return (
    <View style={styles.gapSm}>
      <TextInput
        mode="outlined"
        label={t('form.fields.tags')}
        value={text}
        onChangeText={(next) => {
          // A comma finishes a tag, which is handy on phone keyboards.
          if (next.endsWith(',')) add(next.slice(0, -1));
          else setText(next);
        }}
        onSubmitEditing={() => add(text)}
        submitBehavior="submit"
        right={text.trim() ? <TextInput.Icon icon="plus" onPress={() => add(text)} /> : undefined}
        testID="tag-input"
      />
      {value.length > 0 || unused.length > 0 ? (
        <View style={styles.chips}>
          {value.map((tag) => (
            <Chip key={tag} compact onClose={() => onChange(value.filter((v) => v !== tag))}>
              {tag}
            </Chip>
          ))}
          {unused.map((tag) => (
            <Chip key={`s-${tag}`} compact mode="outlined" icon="plus" onPress={() => add(tag)}>
              {tag}
            </Chip>
          ))}
        </View>
      ) : null}
    </View>
  );
}

// ---------- Reorderable lists ----------

function DragHandle({ drag, label }: { drag: () => void; label: string }) {
  const theme = useTheme();
  return (
    <Pressable onPressIn={drag} hitSlop={8} accessibilityLabel={label} style={styles.handle}>
      <Icon source="drag" size={24} color={theme.colors.onSurfaceVariant} />
    </Pressable>
  );
}

type IngredientEditing =
  | { kind: 'ingredient'; index: number | null; item: IngredientFormItem | null }
  | { kind: 'group'; index: number | null; item: GroupFormItem | null }
  | null;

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
  const { language, unitLabel } = useRecipeFormat();
  const [editing, setEditing] = useState<IngredientEditing>(null);

  const saveRow = (row: IngredientFormRow) => {
    if (editing?.index === null || editing === null) onChange([...rows, row]);
    else onChange(rows.map((current, i) => (i === editing.index ? row : current)));
    setEditing(null);
  };
  const removeRow = () => {
    if (editing && editing.index !== null) onChange(rows.filter((_, i) => i !== editing.index));
    setEditing(null);
  };

  const renderItem = ({ item, drag, isActive, getIndex }: RenderItemParams<IngredientFormRow>) => {
    const open = () => {
      const index = getIndex() ?? null;
      setEditing(
        item.kind === 'group'
          ? { kind: 'group', index, item }
          : { kind: 'ingredient', index, item },
      );
    };
    let content;
    if (item.kind === 'group') {
      content = (
        <Text variant="titleSmall" style={[styles.flex, { color: theme.colors.secondary }]}>
          {t('form.group', { label: item.label })}
        </Text>
      );
    } else {
      const quantity = parseQuantity(item.quantity);
      const parts = ingredientLineParts(
        {
          rawText: item.rawText,
          quantity: quantity.ok ? quantity.value : null,
          unit: item.unit,
          preparation: item.preparation || null,
          optional: item.optional,
        },
        { language, unitLabel, optionalLabel: t('detail.optional') },
      );
      content = (
        <Text variant="bodyLarge" style={styles.flex} numberOfLines={2}>
          {parts.amount ? <Text style={styles.bold}>{`${parts.amount} `}</Text> : null}
          {parts.name}
          {parts.notes.length > 0 ? (
            <Text
              style={{ color: theme.colors.onSurfaceVariant }}
            >{`, ${parts.notes.join(', ')}`}</Text>
          ) : null}
        </Text>
      );
    }
    return (
      <ScaleDecorator>
        <Surface
          elevation={isActive ? 2 : 0}
          style={[styles.listRow, { backgroundColor: theme.colors.surface }]}
        >
          <DragHandle drag={drag} label={t('form.dragHandle')} />
          <Pressable onPress={open} style={styles.listRowBody} disabled={isActive}>
            {content}
          </Pressable>
        </Surface>
      </ScaleDecorator>
    );
  };

  return (
    <View style={styles.gapSm}>
      <Text variant="titleMedium" style={styles.sectionTitle}>
        {t('form.sections.ingredients')}
      </Text>
      {rows.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {t('form.emptyIngredients')}
        </Text>
      ) : (
        <>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('form.dragHint')}
          </Text>
          <NestableDraggableFlatList
            data={rows}
            keyExtractor={(row) => row.key}
            onDragEnd={({ data }) => onChange(data)}
            renderItem={renderItem}
            activationDistance={8}
          />
        </>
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

  const save = (step: StepFormRow) => {
    if (!editing || editing.index === null) onChange([...steps, step]);
    else onChange(steps.map((current, i) => (i === editing.index ? step : current)));
    setEditing(null);
  };
  const remove = () => {
    if (editing && editing.index !== null) onChange(steps.filter((_, i) => i !== editing.index));
    setEditing(null);
  };

  const renderItem = ({ item, drag, isActive, getIndex }: RenderItemParams<StepFormRow>) => {
    const index = getIndex() ?? 0;
    const extras = [
      item.temperature ? t('detail.temperature', { value: item.temperature }) : null,
      item.minutes ? t('time.minutes', { minutes: item.minutes }) : null,
    ].filter(Boolean);
    return (
      <ScaleDecorator>
        <Surface
          elevation={isActive ? 2 : 0}
          style={[styles.listRow, { backgroundColor: theme.colors.surface }]}
        >
          <DragHandle drag={drag} label={t('form.dragHandle')} />
          <Pressable
            style={styles.listRowBody}
            disabled={isActive}
            onPress={() => setEditing({ index, step: item })}
          >
            <Text variant="bodyLarge" numberOfLines={3} style={styles.flex}>
              <Text style={styles.bold}>{`${index + 1}. `}</Text>
              {item.text}
            </Text>
            {extras.length > 0 ? (
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {extras.join(' · ')}
              </Text>
            ) : null}
          </Pressable>
        </Surface>
      </ScaleDecorator>
    );
  };

  return (
    <View style={styles.gapSm}>
      <Text variant="titleMedium" style={styles.sectionTitle}>
        {t('form.sections.steps')}
      </Text>
      {steps.length === 0 ? (
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {t('form.emptySteps')}
        </Text>
      ) : (
        <NestableDraggableFlatList
          data={steps}
          keyExtractor={(step) => step.key}
          onDragEnd={({ data }) => onChange(data)}
          renderItem={renderItem}
          activationDistance={8}
        />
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
    paddingRight: spacing.sm,
  },
  listRowBody: { flex: 1, paddingVertical: spacing.sm, gap: 2 },
  handle: { padding: spacing.sm },
  bold: { fontWeight: '700' },
});
