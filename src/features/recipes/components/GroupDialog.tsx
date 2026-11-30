import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Button, Dialog, HelperText, Portal, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { newId } from '@/lib/id';
import type { GroupFormItem } from '../form';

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
  const theme = useTheme();
  const [label, setLabel] = useState(group?.label ?? '');
  const [submitted, setSubmitted] = useState(false);
  const error = submitted && label.trim() === '';

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>
          {group ? t('form.groupDialog.editTitle') : t('form.groupDialog.addTitle')}
        </Dialog.Title>
        <Dialog.Content>
          <StableTextInput
            mode="outlined"
            label={t('form.groupDialog.label')}
            value={label}
            autoFocus
            error={error}
            onChangeText={setLabel}
            testID="group-label"
          />
          {error ? <HelperText type="error">{t('validation.required')}</HelperText> : null}
        </Dialog.Content>
        <Dialog.Actions>
          {onRemove ? (
            <Button textColor={theme.colors.error} onPress={onRemove} style={styles.remove}>
              {t('form.remove')}
            </Button>
          ) : null}
          <Button onPress={onDismiss}>{t('form.cancel')}</Button>
          <Button
            testID="group-ok"
            onPress={() => {
              setSubmitted(true);
              if (label.trim() === '') return;
              onSave({ key: group?.key ?? newId(), kind: 'group', label: label.trim() });
            }}
          >
            {t('form.ok')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  remove: { marginRight: 'auto' },
});
