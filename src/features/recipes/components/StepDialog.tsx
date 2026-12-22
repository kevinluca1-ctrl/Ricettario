import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Switch, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { GuideHint } from '@/features/guide/GuideHint';
import { spacing } from '@/theme';
import { parseOptionalNumber } from '../format';
import { emptyStep, type StepFormRow } from '../form';
import { StepPhotosField } from './form/StepPhotosField';

type Props = {
  step: StepFormRow | null | undefined;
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
  onDismiss,
  onSave,
  onRemove,
  onPhotosStored,
}: Props & { step: StepFormRow | null }) {
  const { t } = useTranslation('recipes');
  const { t: tg } = useTranslation('guide');
  const theme = useTheme();
  const [draft, setDraft] = useState<StepFormRow>(() => step ?? emptyStep());
  const [submitted, setSubmitted] = useState(false);

  const temperature = parseOptionalNumber(draft.temperature);
  const minutes = parseOptionalNumber(draft.minutes);
  const minutesValid = minutes.ok && (minutes.value === null || minutes.value >= 0);
  const textError = submitted && draft.text.trim() === '';

  const save = () => {
    setSubmitted(true);
    if (draft.text.trim() === '' || !temperature.ok || !minutesValid) return;
    onSave({ ...draft, text: draft.text.trim() });
  };

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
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
              photos={draft.photos}
              onChange={(photos) => setDraft((d) => ({ ...d, photos }))}
              onStored={onPhotosStored}
            />
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          {onRemove ? (
            <Button textColor={theme.colors.error} onPress={onRemove} style={styles.remove}>
              {t('form.remove')}
            </Button>
          ) : null}
          <Button onPress={onDismiss}>{t('form.cancel')}</Button>
          <Button onPress={save} testID="step-ok">
            {t('form.ok')}
          </Button>
        </Dialog.Actions>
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
  remove: { marginRight: 'auto' },
});
