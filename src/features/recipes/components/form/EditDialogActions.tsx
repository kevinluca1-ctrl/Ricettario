import { StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { StepId } from '@/features/guide/chapters';
import { GuideTarget } from '@/features/guide/GuideTarget';
import { DialogActions } from '@/ui';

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
  return (
    <DialogActions
      remove={onRemove ? { label: t('form.remove'), onPress: onRemove } : null}
      cancel={{
        label: changed ? t('form.discard') : t('form.cancel'),
        onPress: onDiscard,
        testID: `${keepTestID}-discard`,
      }}
      main={{
        label: t('form.keep'),
        onPress: onKeep,
        disabled: keepDisabled,
        testID: keepTestID,
      }}
      wrapMain={(button) => (
        <GuideTarget at={guide} shape="pill" style={styles.frame}>
          {button}
        </GuideTarget>
      )}
    />
  );
}

const styles = StyleSheet.create({
  frame: { marginLeft: 8 },
});
