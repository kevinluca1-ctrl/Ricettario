import { useState } from 'react';
import { Button, Dialog, Portal, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/ui';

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
  const theme = useTheme();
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
        <Dialog.Actions>
          {onDelete ? (
            <Button onPress={onDelete} textColor={theme.colors.error} testID="home-delete">
              {t('dialog.delete')}
            </Button>
          ) : null}
          <Button onPress={onDismiss}>{t('dialog.cancel')}</Button>
          <Button disabled={text.trim() === ''} onPress={() => onSave(text)} testID="home-save">
            {t('dialog.save')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}
