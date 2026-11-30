import { startTransition, useState, type ComponentProps } from 'react';
import { TextInput } from 'react-native-paper';

type Props = Omit<ComponentProps<typeof TextInput>, 'value' | 'defaultValue'> & {
  value: string;
};

/** Recent texts this field reported, so a late echo of one is not taken as a new value. */
const ECHO_MEMORY = 50;

/**
 * Text field that stays responsive with any keyboard (SwiftKey, Gboard, ...),
 * including word suggestions and autocorrect.
 *
 * - Each keystroke is drawn from the field's own state right away; the parent
 *   (e.g. the whole recipe form) is updated afterwards as low-priority work
 *   (`startTransition`). So the field never gets an older text back, which made
 *   the cursor jump and overwrite typed text.
 * - The field is never remounted, so the keyboard never closes while typing.
 * - A parent value that is a late echo of something typed here is ignored; any
 *   other value (a picked suggestion, a reset) replaces the text.
 */
export function StableTextInput({ value, onChangeText, ...rest }: Props) {
  const [text, setText] = useState(value);
  const [known, setKnown] = useState<readonly string[]>([value]);

  if (!known.includes(value)) {
    // Adjusting state during render is React's pattern for this; it runs before drawing.
    setKnown([value]);
    setText(value);
  }

  return (
    <TextInput
      {...rest}
      value={text}
      onChangeText={(next) => {
        setText(next);
        setKnown((current) => [...current.slice(-ECHO_MEMORY), next]);
        if (onChangeText) {
          startTransition(() => {
            onChangeText(next);
          });
        }
      }}
    />
  );
}

StableTextInput.Icon = TextInput.Icon;
StableTextInput.Affix = TextInput.Affix;
