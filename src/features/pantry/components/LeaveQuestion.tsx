import { useTranslation } from 'react-i18next';

import { useLeaveGuard } from '@/features/recipes/components/form/useLeaveGuard';
import { ConfirmDialog } from '@/ui';

/** Asks before a list the AI read (and the user may have corrected) is thrown away. */
export function LeaveQuestion({
  active,
  body,
}: {
  active: boolean;
  /** What would be lost, when it is not the reading of a photo. */
  body?: string;
}) {
  const { t } = useTranslation('pantry');
  const leave = useLeaveGuard(active);
  return (
    <ConfirmDialog
      visible={leave.asking}
      title={t('leave.title')}
      body={body ?? t('leave.body')}
      cancelLabel={t('leave.keep')}
      confirmLabel={t('leave.discard')}
      onCancel={leave.keepEditing}
      onConfirm={leave.discard}
      confirmTestID="leave-discard"
    />
  );
}
