import type { ReactNode } from 'react';
import { StyleSheet } from 'react-native';
import { Button, Dialog, Portal, Text, useTheme } from 'react-native-paper';

import { spacing } from '@/theme';

type Props = {
  visible: boolean;
  title: string;
  /** A sentence, or several blocks when the body needs more than one. */
  body: ReactNode;
  cancelLabel: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
  /** Shows the confirm action in the error colour (delete, discard). */
  destructive?: boolean;
  confirmTestID?: string;
};

/** Yes/no question before an action that cannot be undone easily. */
export function ConfirmDialog({
  visible,
  title,
  body,
  cancelLabel,
  confirmLabel,
  onCancel,
  onConfirm,
  destructive = false,
  confirmTestID,
}: Props) {
  const theme = useTheme();
  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onCancel}>
        <Dialog.Title>{title}</Dialog.Title>
        <Dialog.Content style={styles.content}>
          {typeof body === 'string' ? <Text variant="bodyMedium">{body}</Text> : body}
        </Dialog.Content>
        <Dialog.Actions>
          <Button onPress={onCancel}>{cancelLabel}</Button>
          <Button
            onPress={onConfirm}
            textColor={destructive ? theme.colors.error : undefined}
            testID={confirmTestID}
          >
            {confirmLabel}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.sm },
});
