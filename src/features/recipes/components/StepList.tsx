import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { RecipeStepWithPhotos } from '@/db/repositories/steps';
import { PhotoViewer } from '@/features/photos/PhotoViewer';
import { resolvePhotoUri } from '@/lib/photoFiles';
import { isWide } from '@/lib/photoSize';
import { radius, spacing } from '@/theme';
import { Chip } from '@/ui';
import { formatNumber } from '../format';
import type { Mentions } from '../mentions';
import { useRecipeFormat } from '../useRecipeFormat';
import { StepText } from './StepText';

/** Steps on the recipe card. Step photos stay one tap away (a chip opens them). */
export function StepList({
  steps,
  mentions = null,
}: {
  steps: RecipeStepWithPhotos[];
  /** Ingredients to mark in the text. */
  mentions?: Mentions | null;
}) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language, formatMinutes } = useRecipeFormat();
  const [viewing, setViewing] = useState<RecipeStepWithPhotos | null>(null);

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
            <StepText mentions={mentions}>{step.text}</StepText>
            {step.temperatureC !== null || step.durationSec !== null || step.photos.length > 0 ? (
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
                {step.photos.length > 0 ? (
                  <Chip
                    compact
                    icon="camera-outline"
                    onPress={() => setViewing(step)}
                    testID={`step-photos-${index}`}
                  >
                    {t('detail.stepPhotos', { count: step.photos.length })}
                  </Chip>
                ) : null}
              </View>
            ) : null}
          </View>
        </View>
      ))}
      <PhotoViewer
        photos={(viewing?.photos ?? []).map((photo) => ({
          key: photo.id,
          uri: resolvePhotoUri(photo.uriLocal),
          wide: isWide(photo),
        }))}
        index={viewing ? 0 : null}
        onClose={() => setViewing(null)}
      />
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
