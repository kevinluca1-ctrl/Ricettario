import { useState } from 'react';
import { Dialog, HelperText, Portal } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { newId } from '@/lib/id';
import { tidyText } from '@/lib/tidyText';
import type { GroupFormItem } from '../form';
import { EditDialogActions } from './form/EditDialogActions';

type Props = {
  group: GroupFormItem | null | undefined;
  onDismiss: () => void;
  onSave: (group: GroupFormItem) => void;
  onRemove?: () => void;
};

export function GroupDialog({ group, ...rest }: Props) {
  if (group === undefined) return null;
  return <GroupDialogContent key={group?.key ?? 'new'} group={group} {...rest} />;
}

function GroupDialogContent({
  group,
  onDismiss,
  onSave,
  onRemove,
}: Props & { group: GroupFormItem | null }) {
  const { t } = useTranslation('recipes');
  const [label, setLabel] = useState(group?.label ?? '');
  const [submitted, setSubmitted] = useState(false);
  const error = submitted && label.trim() === '';
  const changed = label !== (group?.label ?? '');
  // A tap beside the window or the back button keeps what was typed.
  const keep = () => {
    setSubmitted(true);
    const clean = tidyText(label);
    if (clean === '') return;
    onSave({ key: group?.key ?? newId(), kind: 'group', label: clean });
  };

  return (
    <Portal>
      <Dialog visible onDismiss={changed ? keep : onDismiss}>
        <Dialog.Title>
          {group ? t('form.groupDialog.editTitle') : t('form.groupDialog.addTitle')}
        </Dialog.Title>
        <Dialog.Content>
          <StableTextInput
            label={t('form.groupDialog.label')}
            value={label}
            autoFocus
            error={error}
            onChangeText={setLabel}
            testID="group-label"
          />
          {error ? <HelperText type="error">{t('validation.required')}</HelperText> : null}
        </Dialog.Content>
        <EditDialogActions
          changed={changed}
          onRemove={onRemove}
          onDiscard={onDismiss}
          onKeep={keep}
          keepTestID="group-ok"
        />
      </Dialog>
    </Portal>
  );
}
