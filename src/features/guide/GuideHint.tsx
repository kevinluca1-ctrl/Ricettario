import { StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

import { chapterOf, type ChapterId, type StepId } from './chapters';
import { skipStep, useCurrentStep } from './store';

type Props = {
  /** The margin at the sides, that of the fields below it. */
  inset?: number;
  at: StepId | readonly StepId[];
  /** Does the step with the example of the lesson. */
  action?: { label: string; onPress: () => void };
};

/** What to do now, in a window or menu, which covers the bar of the guide. Only while guided. */
export function GuideHint({ at, action, inset = 0 }: Props) {
  const { t } = useTranslation('guide');
  const theme = useTheme();
  const id = useCurrentStep(at);
  if (!id) return null;
  const [chapter, step] = id.split('.') as [ChapterId, string];
  const optional = chapterOf(chapter).steps.find((item) => item.key === step)?.optional;
  const ink = theme.colors.onTertiaryContainer;
  return (
    <View
      style={[
        styles.hint,
        { backgroundColor: theme.colors.tertiaryContainer, marginHorizontal: inset },
      ]}
      accessibilityLiveRegion="polite"
      testID="guide-hint"
    >
      <View style={styles.row}>
        <Icon source="school-outline" size={22} color={ink} />
        <Text variant="bodyMedium" style={[styles.text, { color: ink }]}>
          {t(`chapters.${chapter}.steps.${step}` as 'chapters.recipe.steps.plus')}
        </Text>
      </View>
      {optional ? (
        <Button
          compact
          textColor={ink}
          style={styles.button}
          onPress={skipStep}
          testID="guide-skip"
        >
          {t('skip')}
        </Button>
      ) : null}
      {action ? (
        <Button
          compact
          mode="contained"
          style={styles.button}
          onPress={action.onPress}
          testID="guide-example"
        >
          {action.label}
        </Button>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  hint: { padding: 12, borderRadius: radius.md, marginBottom: spacing.sm, gap: spacing.xs },
  row: { flexDirection: 'row', gap: 12 },
  text: { flex: 1 },
  button: { alignSelf: 'flex-end' },
});
