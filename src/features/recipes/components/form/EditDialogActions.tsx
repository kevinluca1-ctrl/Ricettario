import { StyleSheet } from 'react-native';
import { Button, Dialog, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { StepId } from '@/features/guide/chapters';
import { GuideTarget } from '@/features/guide/GuideTarget';

type Props = {
  /** Something was changed: leaving without keeping it is then called "Discard". */
  changed: boolean;
  onRemove?: () => void;
  onDiscard: () => void;
  onKeep: () => void;
  /** Something in the window still waits for a decision. */
  keepDisabled?: boolean;
  keepTestID: string;
  /** Steps of the guide that end with "Keep changes". */
  guide?: readonly StepId[];
};

/** The buttons of a window of the recipe form (step, ingredient, group). */
export function EditDialogActions({
  changed,
  onRemove,
  onDiscard,
  onKeep,
  keepDisabled = false,
  keepTestID,
  guide = [],
}: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  return (
    <Dialog.Actions>
      {onRemove ? (
        <Button textColor={theme.colors.error} onPress={onRemove} style={styles.remove}>
          {t('form.remove')}
        </Button>
      ) : null}
      <Button onPress={onDiscard} testID={`${keepTestID}-discard`}>
        {changed ? t('form.discard') : t('form.cancel')}
      </Button>
      <GuideTarget at={guide} shape="pill" style={styles.frame}>
        <Button
          mode="contained"
          onPress={onKeep}
          disabled={keepDisabled}
          style={styles.keep}
          testID={keepTestID}
        >
          {t('form.keep')}
        </Button>
      </GuideTarget>
    </Dialog.Actions>
  );
}

const styles = StyleSheet.create({
  remove: { marginRight: 'auto' },
  keep: { paddingHorizontal: 8 },
  frame: { marginLeft: 8 },
});
