import { StyleSheet } from 'react-native';
import { Button, Dialog, Portal, ProgressBar, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';

type Props = {
  total: number;
  loaded: number;
  /** Photos the website did not give; more than 0 once everything was tried. */
  failed: number;
  /** Goes on without the photos that are still missing. */
  onSkip: () => void;
  onContinue: () => void;
};

/** After Save: the recipe is stored, its step photos are still coming from the website. */
export function StepPhotoProgress({ total, loaded, failed, onSkip, onContinue }: Props) {
  const { t } = useTranslation('recipes');
  return (
    <Portal>
      <Dialog visible dismissable={false} testID="step-photo-progress">
        <Dialog.Title>{t('import.photos.title')}</Dialog.Title>
        <Dialog.Content style={styles.content}>
          <Text variant="bodyMedium">
            {failed > 0
              ? t('import.photos.failed', { count: failed })
              : t('import.photos.progress', { loaded, total })}
          </Text>
          {failed > 0 ? null : <ProgressBar progress={total > 0 ? loaded / total : 0} />}
        </Dialog.Content>
        <Dialog.Actions>
          {failed > 0 ? (
            <Button onPress={onContinue} testID="step-photo-continue">
              {t('import.photos.continue')}
            </Button>
          ) : (
            <Button onPress={onSkip} testID="step-photo-skip">
              {t('import.photos.skip')}
            </Button>
          )}
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.md },
});
