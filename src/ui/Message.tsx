import { useState } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import { Snackbar } from 'react-native-paper';

/** Long enough to read a line, and to reach a button where there is one. */
const READ_MS = 4000;
const ACT_MS = 7000;

type Props = {
  /** Null hides it. */
  text: string | null;
  onDismiss: () => void;
  action?: { label: string; onPress: () => void; testID?: string };
  /** Lifts it above a bar at the bottom. */
  wrapperStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

/** The short message at the bottom after something was done, with a way back where there is one. */
export function Message({ text, onDismiss, action, wrapperStyle, testID }: Props) {
  // The text stays while the message fades out; an empty box would flash up otherwise.
  const [shown, setShown] = useState(text);
  if (text !== null && text !== shown) setShown(text);
  return (
    <Snackbar
      visible={text !== null}
      onDismiss={onDismiss}
      duration={action ? ACT_MS : READ_MS}
      action={action}
      wrapperStyle={wrapperStyle}
      testID={testID}
    >
      {shown ?? ''}
    </Snackbar>
  );
}
