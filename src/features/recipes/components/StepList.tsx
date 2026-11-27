import { StyleSheet, View } from 'react-native';
import { Chip, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { RecipeStepRow } from '@/db/repositories/recipes';
import { radius, spacing } from '@/theme';
import { formatNumber } from '../format';
import { useRecipeFormat } from '../useRecipeFormat';

export function StepList({ steps }: { steps: RecipeStepRow[] }) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language, formatMinutes } = useRecipeFormat();

  return (
    <View style={styles.list}>
      {steps.map((step, index) => (
        <View key={step.id} style={styles.step}>
          <View style={[styles.number, { backgroundColor: theme.colors.primaryContainer }]}>
            <Text variant="labelLarge" style={{ color: theme.colors.onPrimaryContainer }}>
              {index + 1}
            </Text>
          </View>
          <View style={styles.body}>
            <Text variant="bodyLarge">{step.text}</Text>
            {step.temperatureC !== null || step.durationSec !== null ? (
              <View style={styles.chips}>
                {step.temperatureC !== null ? (
                  <Chip compact icon="thermometer">
                    {t('detail.temperature', { value: formatNumber(step.temperatureC, language) })}
                  </Chip>
                ) : null}
                {step.durationSec !== null ? (
                  <Chip compact icon={step.timer ? 'timer-outline' : 'clock-outline'}>
                    {formatMinutes(step.durationSec / 60)}
                  </Chip>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  step: { flexDirection: 'row', gap: spacing.md },
  number: {
    width: 28,
    height: 28,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
