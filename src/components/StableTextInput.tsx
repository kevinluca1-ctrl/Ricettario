import { useState, type ComponentProps } from 'react';
import { TextInput as NativeTextInput } from 'react-native';
import { TextInput } from 'react-native-paper';

type Props = Omit<ComponentProps<typeof TextInput>, 'value' | 'defaultValue' | 'render'> & {
  value: string;
};

/**
 * Paper TextInput whose native field owns the text while typing.
 *
 * A controlled field gets its text set again on every keystroke; when that
 * arrives late (the screen behind it re-renders slowly), Android puts back an
 * older text and the cursor jumps and overwrites what was typed. Here the native
 * field only receives a starting text. A change that did not come from typing
 * (picking a suggestion, resetting the form) remounts the field with the new text.
 */
export function StableTextInput({ value, onChangeText, ...rest }: Props) {
  const [typed, setTyped] = useState(value);
  const [mountValue, setMountValue] = useState(value);
  const [generation, setGeneration] = useState(0);

  // The value changed from outside: remount with it (adjusting state during
  // render is React's recommended pattern and happens before anything is drawn).
  if (value !== typed) {
    setTyped(value);
    setMountValue(value);
    setGeneration((g) => g + 1);
  }

  return (
    <TextInput
      key={generation}
      {...rest}
      defaultValue={mountValue}
      onChangeText={(text) => {
        setTyped(text);
        onChangeText?.(text);
      }}
      // Paper passes its own `value`; the native field gets only the starting text.
      render={({ value: _controlled, ...inputProps }) => (
        // Paper types its ref for its own input; the native one accepts the same props.
        <NativeTextInput
          {...(inputProps as ComponentProps<typeof NativeTextInput>)}
          defaultValue={mountValue}
        />
      )}
    />
  );
}

StableTextInput.Icon = TextInput.Icon;
StableTextInput.Affix = TextInput.Affix;
