// Step list of the recipe form. A plain list: it scrolls with the form;
// reordering happens in ReorderSheet.
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { withRow, type StepFormRow } from '../../form';
import { ReorderSheet } from '../ReorderSheet';
import { StepDialog } from '../StepDialog';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { FormSectionHeader, formStyles } from './FormSection';

export function StepEditor({
  title,
  steps,
  onChange,
  onTyping,
  error,
  onPhotosStored,
}: {
  /** Title of the recipe, for AI images. */
  title: string;
  steps: StepFormRow[];
  onChange: (steps: StepFormRow[]) => void;
  /** The list with the step of the open window in it; null when no window is open. */
  onTyping: (steps: StepFormRow[] | null) => void;
  error: string | undefined;
  onPhotosStored: (paths: string[]) => void;
}) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const [editing, setEditing] = useState<{ index: number | null; step: StepFormRow | null } | null>(
    null,
  );
  const [reordering, setReordering] = useState(false);

  const close = () => {
    onTyping(null);
    setEditing(null);
  };
  const at = editing?.index ?? null;
  const save = (step: StepFormRow) => {
    onChange(withRow(steps, at, step));
    close();
  };
  const remove = () => {
    if (at !== null) onChange(steps.filter((_, i) => i !== at));
    close();
  };
  const typing = useCallback(
    (step: StepFormRow) => onTyping(step.text.trim() ? withRow(steps, at, step) : null),
    [at, onTyping, steps],
  );

  const stepLabel = (item: StepFormRow, index: number) => {
    const extras = [
      item.temperature ? t('detail.temperature', { value: item.temperature }) : null,
      item.minutes ? t('time.minutes', { minutes: item.minutes }) : null,
      item.photos.length > 0 ? t('form.stepPhotoCount', { count: item.photos.length }) : null,
    ].filter(Boolean);
    return (
      <View style={styles.stepLabel}>
        <Text variant="bodyLarge" numberOfLines={3}>
          <Text style={formStyles.bold}>{`${index + 1}. `}</Text>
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
    <View style={formStyles.gapSm}>
      <FormSectionHeader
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
            accessibilityRole="button"
            onPress={() => setEditing({ index, step: item })}
            style={[formStyles.listRow, { backgroundColor: theme.colors.surface }]}
            testID={`step-row-${index}`}
          >
            {stepLabel(item, index)}
          </Pressable>
        ))
      )}
      {error ? <HelperText type="error">{error}</HelperText> : null}
      <View style={formStyles.chips}>
        <GuideTarget at="recipe.step" shape="pill">
          <Button
            mode="outlined"
            icon="plus"
            testID="add-step"
            onPress={() => setEditing({ index: null, step: null })}
          >
            {t('form.addStep')}
          </Button>
        </GuideTarget>
      </View>
      <StepDialog
        step={editing ? editing.step : undefined}
        title={title}
        onDismiss={close}
        onSave={save}
        onTyping={typing}
        onRemove={editing?.index != null ? remove : undefined}
        onPhotosStored={onPhotosStored}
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
  stepLabel: { gap: 2, flexShrink: 1 },
});
