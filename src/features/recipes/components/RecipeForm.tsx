import { Stack } from 'expo-router';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Controller, useForm, useWatch, type Path } from 'react-hook-form';
import { StyleSheet, View } from 'react-native';
import { Button, HelperText, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { DIFFICULTIES } from '@/db/schema/types';
import { OriginField, ThemeField } from '@/features/atlas/components/AtlasFields';
import { DietConsentDialog } from '@/features/diets/DietConsentDialog';
import { DraftBanner } from '@/features/drafts/components/DraftBanner';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { useAiPaused, useGuideFact } from '@/features/guide/store';
import { HelpButton } from '@/features/help/HelpButton';
import type { SuggestibleField } from '@/features/suggestions/candidates';
import { FilledInLegend, FillWithAi } from '@/features/suggestions/components/FilledIn';
import { SuggestedField } from '@/features/suggestions/components/SuggestedField';
import { TitleSuggestions } from '@/features/suggestions/components/TitleSuggestions';
import { useFormSuggestions, type SuggestedBy } from '@/features/suggestions/useFormSuggestions';
import type { Language } from '@/i18n/languages';
import { useLanguage } from '@/i18n/LanguageProvider';
import { radius, spacing } from '@/theme';
import { FormScroll, Card, Chip, ListRow } from '@/ui';
import { parseQuantity } from '../format';
import { emptyFields, needsWriting, type GapField } from '../fillWithAi';
import { fromFormValues, type RecipeFormField, type RecipeFormValues } from '../form';
import type { RecipeInput } from '../schema';
import { useGapFiller } from '../useGapFiller';
import { EquipmentEditor } from './Equipment';
import { FormSectionTitle, formStyles } from './form/FormSection';
import { GoodToKnowField } from './form/GoodToKnowField';
import { IngredientEditor } from './form/IngredientEditor';
import { SpiceField } from './form/SpiceField';
import { StepEditor } from './form/StepEditor';
import { TermField } from './TermPicker';

/** Keeps what is typed until the recipe is saved (docs/adr/0037): the screen says where. */
export type FormDraft = {
  /** When the values were left unfinished; null for a fresh start. Stable functions, please. */
  keptAt: number | null;
  keep: (values: RecipeFormValues, suggested: SuggestedBy) => void;
  /** Photo files stored while the form is open. */
  addFiles: (paths: readonly string[]) => void;
  discard: () => void;
};

type Props = {
  initialValues: RecipeFormValues;
  /** Persist the recipe and navigate away. */
  onSubmit: (input: RecipeInput) => void;
  draft: FormDraft;
  /** Shown above the fields, e.g. the source of an import. */
  header?: ReactNode;
  /** Fields that start out as filled in for the user, e.g. by the AI on import. */
  initialSuggested?: SuggestedBy;
  /** Language the recipe is written in; the app's own when left out. */
  language?: Language;
  /** Lets the AI fill the empty fields as soon as the form is open. */
  autoFill?: boolean;
};

/** Fields that wait behind "More details" in an empty form. */
const MORE_FIELDS = [
  'description',
  'prepMin',
  'cookMin',
  'restMin',
  'difficulty',
  'spiceLevel',
  'course',
  'cuisine',
  'tags',
  'origins',
  'themeIds',
  'appliances',
  'notes',
  'goodToKnow',
  'dishLocalName',
  'sourceAttribution',
] as const satisfies readonly (keyof RecipeFormValues)[];

const isFilled = (value: string | number | readonly unknown[] | null) =>
  typeof value === 'number' || (!!value && value.length > 0);

/** Translated error text for an error key from the form conversion. */
function useErrorText() {
  const { t } = useTranslation('recipes');
  return (key: string | undefined) =>
    key
      ? t(key as 'validation.required', { defaultValue: t('validation.invalidValue') })
      : undefined;
}

/** Parts of the form with a heading of their own; the others are single text fields. */
const BLOCKS: readonly SuggestibleField[] = [
  'ingredients',
  'steps',
  'difficulty',
  'course',
  'cuisine',
  'tags',
  'origins',
  'themeIds',
  'appliances',
];

export function RecipeForm({
  initialValues,
  onSubmit,
  draft,
  header,
  initialSuggested,
  autoFill = false,
  language: written,
}: Props) {
  const { t } = useTranslation('recipes');
  const { t: tAtlas } = useTranslation('atlas');
  const theme = useTheme();
  const { language: appLanguage } = useLanguage();
  const language = written ?? appLanguage;
  const errorText = useErrorText();
  const [saved, setSaved] = useState<RecipeInput | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);

  const form = useForm<RecipeFormValues>({ defaultValues: initialValues });
  const {
    control,
    handleSubmit,
    setError,
    clearErrors,
    formState: { errors },
  } = form;
  const suggestions = useFormSuggestions(form, initialSuggested);
  const filler = useGapFiller(form, suggestions, autoFill, language);
  const values = useWatch({ control }) as RecipeFormValues;
  const missing = emptyFields(values);
  const nothingToAdd = filler.state.status === 'done' && filler.state.count === 0;
  const { title, servings: servingsText, steps: stepRows } = values;
  const servingsValue = parseQuantity(servingsText);
  const servings = servingsValue.ok && servingsValue.value ? servingsValue.value : null;
  // Known dishes show while the title is being typed, until one is picked or the user
  // moves on to another field.
  const [titleTyped, setTitleTyped] = useState(false);
  useEffect(() => {
    return form.subscribe({
      formState: { values: true },
      callback: ({ name, type }) => {
        if (type === 'change' && name) setTitleTyped(name === 'title');
      },
    });
  }, [form]);

  /** Frames a field while it holds what was filled in for the user. */
  const suggestable = (name: SuggestibleField, node: ReactNode) => (
    <SuggestedField
      source={suggestions.suggested[name]}
      block={BLOCKS.includes(name)}
      testID={`suggested-${name}`}
    >
      {node}
    </SuggestedField>
  );

  useGuideFact('form', {
    ingredients: values.ingredients.filter((row) => row.kind === 'ingredient').length,
    steps: stepRows.length,
  });
  useGuideFact('title', title);
  useGuideFact('aiFilled', filler.state.status === 'done');
  const aiPaused = useAiPaused();

  // The first look shows what every recipe needs. What is filled in, suggested or wrong is
  // never hidden behind the row that opens the rest.
  const [more, setMore] = useState<boolean | null>(null);
  const [filled] = useState(() => MORE_FIELDS.some((name) => isFilled(initialValues[name])));
  const needed =
    filled ||
    MORE_FIELDS.some((name) => name in suggestions.suggested || errors[name] !== undefined);
  // Once open it stays open, also when the suggestions that opened it are removed again.
  if (more === null && needed) setMore(true);
  const showMore = more ?? needed;

  // Every change goes into the draft, also what is still being typed in an open window.
  const { keep } = draft;
  const { suggested } = suggestions;
  const open = useRef<Partial<Pick<RecipeFormValues, 'ingredients' | 'steps'>>>({});
  useEffect(() => {
    keep({ ...values, ...open.current }, suggested);
  }, [keep, suggested, values]);
  const typingIn = useCallback(
    (list: 'ingredients' | 'steps', rows: RecipeFormValues[typeof list] | null) => {
      open.current = rows ? { [list]: rows } : {};
      keep({ ...form.getValues(), ...open.current }, suggested);
    },
    [form, keep, suggested],
  );
  const typingIngredient = useCallback(
    (rows: RecipeFormValues['ingredients'] | null) => typingIn('ingredients', rows),
    [typingIn],
  );
  const typingStep = useCallback(
    (rows: RecipeFormValues['steps'] | null) => typingIn('steps', rows),
    [typingIn],
  );

  useEffect(() => {
    if (saved) onSubmit(saved);
  }, [saved, onSubmit]);

  const submit = handleSubmit((values) => {
    clearErrors();
    const result = fromFormValues(values);
    if (!result.ok) {
      setSaveFailed(true);
      if (MORE_FIELDS.some((name) => name in result.errors)) setMore(true);
      for (const [field, message] of Object.entries(result.errors)) {
        setError(field as Path<RecipeFormValues>, { type: 'validate', message });
      }
      return;
    }
    setSaveFailed(false);
    setSaved(result.input);
  });

  // Without ingredients or steps the panel says so in a sentence of its own.
  const fieldName = (name: GapField) =>
    name === 'ingredients' || name === 'steps'
      ? t(`form.sections.${name}`)
      : t(`form.fields.${name}`);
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
            <View style={styles.actions}>
              <HelpButton topic="form" />
              <GuideTarget at={['recipe.save', 'aiDraft.save', 'aiText.save']} shape="pill">
                <Button mode="contained-tonal" onPress={() => void submit()} testID="save-recipe">
                  {t('form.save')}
                </Button>
              </GuideTarget>
            </View>
          ),
        }}
      />
      <FormScroll contentContainerStyle={styles.content}>
        {saveFailed ? (
          <Surface
            style={[styles.banner, { backgroundColor: theme.colors.errorContainer }]}
            elevation={0}
          >
            <Text style={{ color: theme.colors.onErrorContainer }}>{t('form.saveError')}</Text>
          </Surface>
        ) : null}

        {draft.keptAt !== null ? <DraftBanner at={draft.keptAt} onDiscard={draft.discard} /> : null}
        {header}
        <Text variant="titleMedium">{t('form.sections.basics')}</Text>
        <GuideTarget at="recipe.name" shape="pill">
          {textField('title', t('form.fields.title'))}
        </GuideTarget>
        {titleTyped && !aiPaused ? (
          <TitleSuggestions
            title={title}
            onPick={(picked, values, source, wikidataId) => {
              setTitleTyped(false);
              form.setValue('title', picked, { shouldDirty: true });
              form.setValue('wikidataId', wikidataId ?? '', { shouldDirty: true });
              const { title: _title, ...rest } = values;
              suggestions.apply(rest, source);
            }}
          />
        ) : null}
        {Object.keys(suggested).length > 0 ? <FilledInLegend onUndo={suggestions.undo} /> : null}
        <FillWithAi
          fill={
            // Once the AI had nothing to add, asking again would only repeat that.
            filler.open &&
            !aiPaused &&
            title.trim().length > 2 &&
            missing.length > 0 &&
            !nothingToAdd
              ? {
                  missing: missing.map((name) => fieldName(name)),
                  writes: needsWriting(values),
                  onPress: filler.run,
                }
              : null
          }
          busy={filler.state.status === 'busy'}
          error={filler.state.status === 'error' ? filler.state.error : null}
          nothing={nothingToAdd}
        />
        <View style={styles.row}>
          <View style={formStyles.flex}>
            {suggestable(
              'servings',
              textField('servings', t('form.fields.servings'), { keyboardType: 'decimal-pad' }),
            )}
          </View>
          <View style={styles.flex2}>
            {suggestable('yieldNote', textField('yieldNote', t('form.fields.yieldNote')))}
          </View>
        </View>
        <Controller
          control={control}
          name="ingredients"
          render={({ field }) =>
            suggestable(
              'ingredients',
              <IngredientEditor
                rows={field.value}
                onChange={field.onChange}
                onTyping={typingIngredient}
                error={fieldError('ingredients')}
                servings={servings}
                title={title}
                stepTexts={stepRows.map((step) => step.text)}
                language={language}
              />,
            )
          }
        />

        <Controller
          control={control}
          name="steps"
          render={({ field }) =>
            suggestable(
              'steps',
              <StepEditor
                title={title}
                steps={field.value}
                onChange={field.onChange}
                onTyping={typingStep}
                error={fieldError('steps')}
                onPhotosStored={draft.addFiles}
              />,
            )
          }
        />

        <Card>
          <ListRow
            icon="tune-variant"
            title={t('form.more.title')}
            description={t('form.more.hint')}
            expanded={showMore}
            onPress={() => setMore(!showMore)}
            testID="form-more"
          />
        </Card>
        {showMore ? (
          <>
            {suggestable(
              'description',
              textField('description', t('form.fields.description'), { multiline: true }),
            )}
            <View style={formStyles.gapSm}>
              <Text variant="labelLarge">{t('form.fields.times')}</Text>
              <View style={styles.row}>
                <View style={formStyles.flex}>
                  {suggestable(
                    'prepMin',
                    textField('prepMin', t('form.fields.prepMin'), { keyboardType: 'number-pad' }),
                  )}
                </View>
                <View style={formStyles.flex}>
                  {suggestable(
                    'cookMin',
                    textField('cookMin', t('form.fields.cookMin'), { keyboardType: 'number-pad' }),
                  )}
                </View>
                <View style={formStyles.flex}>
                  {suggestable(
                    'restMin',
                    textField('restMin', t('form.fields.restMin'), { keyboardType: 'number-pad' }),
                  )}
                </View>
              </View>
            </View>

            <Controller
              control={control}
              name="difficulty"
              render={({ field }) =>
                suggestable(
                  'difficulty',
                  <View style={formStyles.gapSm}>
                    <Text variant="labelLarge">{t('form.fields.difficulty')}</Text>
                    <View style={formStyles.chips}>
                      {DIFFICULTIES.map((level) => (
                        <Chip
                          key={level}
                          selected={field.value === level}
                          onPress={() => field.onChange(field.value === level ? null : level)}
                        >
                          {t(`difficulty.${level}`)}
                        </Chip>
                      ))}
                    </View>
                  </View>,
                )
              }
            />

            <Controller
              control={control}
              name="spiceLevel"
              render={({ field }) => <SpiceField value={field.value} onChange={field.onChange} />}
            />

            <Controller
              control={control}
              name="course"
              render={({ field }) =>
                suggestable(
                  'course',
                  <TermField
                    kind="course"
                    label={t('form.fields.course')}
                    value={field.value ? [field.value] : []}
                    onChange={(ids) => field.onChange(ids[0] ?? '')}
                    testID="pick-course"
                  />,
                )
              }
            />
            <Controller
              control={control}
              name="cuisine"
              render={({ field }) =>
                suggestable(
                  'cuisine',
                  <TermField
                    kind="cuisine"
                    label={t('form.fields.cuisine')}
                    value={field.value ? [field.value] : []}
                    onChange={(ids) => field.onChange(ids[0] ?? '')}
                    testID="pick-cuisine"
                  />,
                )
              }
            />
            <Controller
              control={control}
              name="tags"
              render={({ field }) =>
                suggestable(
                  'tags',
                  <TermField
                    kind="tag"
                    multiple
                    label={t('form.fields.tags')}
                    value={field.value}
                    onChange={field.onChange}
                    testID="pick-tags"
                  />,
                )
              }
            />

            <FormSectionTitle title={tAtlas('origin.section')} />
            <Controller
              control={control}
              name="origins"
              render={({ field }) =>
                suggestable(
                  'origins',
                  <OriginField value={field.value} onChange={field.onChange} />,
                )
              }
            />
            <Controller
              control={control}
              name="themeIds"
              render={({ field }) =>
                suggestable(
                  'themeIds',
                  <ThemeField value={field.value} onChange={field.onChange} />,
                )
              }
            />

            <FormSectionTitle title={t('form.sections.equipment')} />
            <Controller
              control={control}
              name="appliances"
              render={({ field }) =>
                suggestable(
                  'appliances',
                  <EquipmentEditor value={field.value} onChange={field.onChange} />,
                )
              }
            />

            <FormSectionTitle title={t('form.sections.extra')} />
            {suggestable('notes', textField('notes', t('form.fields.notes'), { multiline: true }))}
            <GoodToKnowField
              title={title}
              language={language}
              onWritten={(text) => suggestions.fill({ goodToKnow: text }, 'ai')}
              empty={values.goodToKnow.trim() === ''}
            >
              {suggestable(
                'goodToKnow',
                textField('goodToKnow', t('detail.goodToKnow'), { multiline: true }),
              )}
            </GoodToKnowField>
            {suggestable(
              'dishLocalName',
              textField('dishLocalName', t('form.fields.dishLocalName')),
            )}
            {textField('sourceAttribution', t('form.fields.sourceAttribution'))}
          </>
        ) : null}
      </FormScroll>

      <DietConsentDialog question={filler.question} />
    </>
  );
}

const styles = StyleSheet.create({
  // Room for the frame of the guide around the last button.
  actions: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.sm },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  banner: { padding: spacing.md, borderRadius: radius.md },
  row: { flexDirection: 'row', gap: spacing.sm, alignItems: 'flex-start' },
  flex2: { flex: 2 },
});
