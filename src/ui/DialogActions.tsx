import type { ReactElement } from 'react';
import { StyleSheet } from 'react-native';
import { Button, Dialog, useTheme } from 'react-native-paper';

type Action = { label: string; onPress: () => void; disabled?: boolean; testID?: string };

type Props = {
  /** Leaves the window without keeping anything. */
  cancel: Action;
  /** What the window is for: the only filled button. */
  main: Action;
  /** Deletes what is being edited: red, away from the others. */
  remove?: Action | null;
  /** Puts the main button into a frame, for the guide. */
  wrapMain?: (button: ReactElement) => ReactElement;
};

/** The buttons of every window with fields. A plain question uses ConfirmDialog. */
export function DialogActions({ cancel, main, remove, wrapMain }: Props) {
  const theme = useTheme();
  const button = (
    <Button
      mode="contained"
      onPress={main.onPress}
      disabled={main.disabled}
      style={styles.main}
      testID={main.testID}
    >
      {main.label}
    </Button>
  );
  return (
    <Dialog.Actions style={styles.row}>
      {remove ? (
        <Button
          textColor={theme.colors.error}
          onPress={remove.onPress}
          disabled={remove.disabled}
          style={styles.remove}
          testID={remove.testID}
        >
          {remove.label}
        </Button>
      ) : null}
      <Button
        onPress={cancel.onPress}
        disabled={cancel.disabled}
        style={styles.cancel}
        testID={cancel.testID}
      >
        {cancel.label}
      </Button>
      {wrapMain ? wrapMain(button) : button}
    </Dialog.Actions>
  );
}

const styles = StyleSheet.create({
  // Long words or a large system font: the main button goes below instead of out of the window.
  row: { flexWrap: 'wrap', rowGap: 4 },
  remove: { marginRight: 'auto' },
  // Paper leaves this gap out when there is nothing to delete.
  cancel: { marginRight: 8 },
  main: { paddingHorizontal: 8 },
});
