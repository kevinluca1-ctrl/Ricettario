import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Dialog, HelperText, Portal, Switch, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { GuideHint } from '@/features/guide/GuideHint';
import { tidyText } from '@/lib/tidyText';
import { spacing } from '@/theme';
import { parseOptionalNumber } from '../format';
import { emptyStep, type StepFormRow } from '../form';
import { EditDialogActions } from './form/EditDialogActions';
import { StepPhotosField, type AiImageState } from './form/StepPhotosField';

type Props = {
  step: StepFormRow | null | undefined;
  /** Title of the recipe, for the AI image. */
  title: string;
  onDismiss: () => void;
  onSave: (step: StepFormRow) => void;
  onRemove?: () => void;
  /** Photo files stored while editing; deleted by the form if never saved. */
  onPhotosStored: (paths: string[]) => void;
};

export function StepDialog({ step, ...rest }: Props) {
  if (step === undefined) return null;
  return <StepDialogContent key={step?.key ?? 'new'} step={step} {...rest} />;
}

function StepDialogContent({
  step,
  title,
  onDismiss,
  onSave,
  onRemove,
  onPhotosStored,
}: Props & { step: StepFormRow | null }) {
  const { t } = useTranslation('recipes');
  const { t: tg } = useTranslation('guide');
  const [start] = useState<StepFormRow>(() => step ?? emptyStep());
  const [draft, setDraft] = useState(start);
  const [image, setImage] = useState<AiImageState>('none');
  const [submitted, setSubmitted] = useState(false);

  const temperature = parseOptionalNumber(draft.temperature);
  const minutes = parseOptionalNumber(draft.minutes);
  const minutesValid = minutes.ok && (minutes.value === null || minutes.value >= 0);
  const textError = submitted && draft.text.trim() === '';

  const changed = JSON.stringify(draft) !== JSON.stringify(start);
  const save = () => {
    setSubmitted(true);
    if (draft.text.trim() === '' || !temperature.ok || !minutesValid) return;
    onSave({ ...draft, text: tidyText(draft.text) });
  };
  // A tap beside the window or the back button keeps what was entered. An AI image that is
  // being made or not decided on yet keeps the window open.
  const close = () => {
    if (image !== 'none') return;
    if (changed) save();
    else onDismiss();
  };

  return (
    <Portal>
      <Dialog visible onDismiss={close} style={styles.dialog}>
        <Dialog.Title>
          {step ? t('form.stepDialog.editTitle') : t('form.stepDialog.addTitle')}
        </Dialog.Title>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <GuideHint chapter="recipe" step="step">
              {tg('chapters.recipe.hints.step')}
            </GuideHint>
            <StableTextInput
              label={t('form.stepDialog.text')}
              value={draft.text}
              multiline
              autoFocus={!step}
              error={textError}
              style={styles.text}
              testID="step-text"
              onChangeText={(text) => setDraft((d) => ({ ...d, text }))}
            />
            {textError ? <HelperText type="error">{t('validation.required')}</HelperText> : null}
            <View style={styles.row}>
              <StableTextInput
                label={t('form.stepDialog.temperature')}
                value={draft.temperature}
                keyboardType="numbers-and-punctuation"
                error={!temperature.ok}
                style={styles.flex}
                onChangeText={(value) => setDraft((d) => ({ ...d, temperature: value }))}
              />
              <StableTextInput
                label={t('form.stepDialog.minutes')}
                value={draft.minutes}
                keyboardType="decimal-pad"
                error={!minutesValid}
                style={styles.flex}
                onChangeText={(value) => setDraft((d) => ({ ...d, minutes: value }))}
              />
            </View>
            {!temperature.ok || !minutesValid ? (
              <HelperText type="error">{t('validation.invalidNumber')}</HelperText>
            ) : null}
            <View style={styles.switchRow}>
              <Text variant="bodyLarge" style={styles.flex}>
                {t('form.stepDialog.timer')}
              </Text>
              <Switch
                value={draft.timer}
                onValueChange={(timer) => setDraft((d) => ({ ...d, timer }))}
              />
            </View>
            <StepPhotosField
              title={title}
              stepText={draft.text}
              photos={draft.photos}
              onImageState={setImage}
              onChange={(photos) => setDraft((d) => ({ ...d, photos }))}
              onStored={onPhotosStored}
            />
          </ScrollView>
        </Dialog.ScrollArea>
        <EditDialogActions
          changed={changed}
          onRemove={onRemove}
          onDiscard={onDismiss}
          onKeep={save}
          keepDisabled={image === 'undecided'}
          keepTestID="step-ok"
        />
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '90%' },
  scrollArea: { paddingHorizontal: 0 },
  content: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm },
  text: { minHeight: 96 },
  row: { flexDirection: 'row', gap: spacing.sm },
  switchRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
});
