import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { Controller, useForm, type Path } from 'react-hook-form';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, HelperText, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { DIFFICULTIES } from '@/db/schema/types';
import { OriginField, ThemeField } from '@/features/atlas/components/AtlasFields';
import { radius, spacing } from '@/theme';
import { ConfirmDialog } from '@/ui';
import { fromFormValues, type RecipeFormField, type RecipeFormValues } from '../form';
import type { RecipeInput } from '../schema';
import { EquipmentEditor } from './Equipment';
import { FormSectionTitle, formStyles } from './form/FormSection';
import { IngredientEditor } from './form/IngredientEditor';
import { StepEditor } from './form/StepEditor';
import { useLeaveGuard } from './form/useLeaveGuard';
import { useStepPhotoCleanup } from './form/useStepPhotoCleanup';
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

  const leave = useLeaveGuard(isDirty && !saved);
  const onPhotosStored = useStepPhotoCleanup(saved);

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
            style: formStyles.flex,
          })}
          {textField('yieldNote', t('form.fields.yieldNote'), { style: styles.flex2 })}
        </View>
        <View style={styles.row}>
          {textField('prepMin', t('form.fields.prepMin'), {
            keyboardType: 'number-pad',
            style: formStyles.flex,
          })}
          {textField('cookMin', t('form.fields.cookMin'), {
            keyboardType: 'number-pad',
            style: formStyles.flex,
          })}
          {textField('restMin', t('form.fields.restMin'), {
            keyboardType: 'number-pad',
            style: formStyles.flex,
          })}
        </View>

        <Controller
          control={control}
          name="difficulty"
          render={({ field }) => (
            <View style={formStyles.gapSm}>
              <Text variant="labelLarge">{t('form.fields.difficulty')}</Text>
              <View style={formStyles.chips}>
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

        <FormSectionTitle title={tAtlas('origin.section')} />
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

        <FormSectionTitle title={t('form.sections.equipment')} />
        <Controller
          control={control}
          name="appliances"
          render={({ field }) => <EquipmentEditor value={field.value} onChange={field.onChange} />}
        />

        <Controller
          control={control}
          name="steps"
          render={({ field }) => (
            <StepEditor
              steps={field.value}
              onChange={field.onChange}
              error={fieldError('steps')}
              onPhotosStored={onPhotosStored}
            />
          )}
        />

        <FormSectionTitle title={t('form.sections.extra')} />
        {textField('notes', t('form.fields.notes'), { multiline: true })}
        {textField('dishLocalName', t('form.fields.dishLocalName'))}
        {textField('sourceAttribution', t('form.fields.sourceAttribution'))}
      </ScrollView>

      <ConfirmDialog
        visible={leave.asking}
        title={t('form.discardTitle')}
        body={t('form.discardBody')}
        cancelLabel={t('form.keepEditing')}
        confirmLabel={t('form.discard')}
        onCancel={leave.keepEditing}
        onConfirm={leave.discard}
        destructive
        confirmTestID="discard-changes"
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  banner: { padding: spacing.md, borderRadius: radius.md },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  flex2: { flex: 2 },
});
