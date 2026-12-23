import { useState } from 'react';
import { Dialog, Portal } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { DialogActions, StableTextInput } from '@/ui';

type Props = {
  /** Null adds a home. */
  name: string | null;
  onDismiss: () => void;
  onSave: (name: string) => void;
  /** Missing for the last home: there is always one. */
  onDelete?: () => void;
};

export function HomeDialog({ name, onDismiss, onSave, onDelete }: Props) {
  const { t } = useTranslation('pantry');
  const [text, setText] = useState(name ?? '');
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>{name === null ? t('homes.addHome') : t('homes.renameHome')}</Dialog.Title>
        <Dialog.Content>
          <StableTextInput
            label={t('homes.homeName')}
            placeholder={t('homes.homeNameHint')}
            value={text}
            onChangeText={setText}
            autoFocus
            testID="home-name"
          />
        </Dialog.Content>
        <DialogActions
          remove={
            onDelete
              ? { label: t('dialog.delete'), onPress: onDelete, testID: 'home-delete' }
              : null
          }
          cancel={{ label: t('dialog.cancel'), onPress: onDismiss }}
          main={{
            label: t('dialog.save'),
            disabled: text.trim() === '',
            onPress: () => onSave(text),
            testID: 'home-save',
          }}
        />
      </Dialog>
    </Portal>
  );
}
