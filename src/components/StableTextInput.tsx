import { startTransition, useState, type ComponentProps } from 'react';
import { Platform, StyleSheet } from 'react-native';
import { TextInput, useTheme } from 'react-native-paper';

import { radius, spacing } from '@/theme';

// The look is fixed here (one design for every field), so a screen cannot pick another one.
type Props = Omit<
  ComponentProps<typeof TextInput>,
  'value' | 'defaultValue' | 'mode' | 'dense' | 'contentStyle' | 'underlineStyle'
> & {
  value: string;
  /** Drops what may not stand here, before it is shown: letters in an amount. */
  accept?: (text: string) => string;
};

/** How many reported texts may wait for their echo, so a late one is not taken as a new value. */
const ECHO_MEMORY = 50;

/**
 * The app's one text field: a filled pill like the search field, with the label inside. Long
 * texts keep the fill and get round corners instead of round ends.
 *
 * It stays responsive with any keyboard (SwiftKey, Gboard, ...),
 * including word suggestions and autocorrect.
 *
 * - Each keystroke is drawn from the field's own state right away; the parent
 *   (e.g. the whole recipe form) is updated afterwards as low-priority work
 *   (`startTransition`). So the field never gets an older text back, which made
 *   the cursor jump and overwrite typed text.
 * - The field is never remounted, so the keyboard never closes while typing.
 * - A parent value that is a late echo of something typed here is ignored; any
 *   other value (a picked suggestion, a reset) replaces the text. Echoes come in
 *   the order of typing, so what the parent has passed is a new value again:
 *   "Add" empties a field that had started empty.
 */
export function StableTextInput({
  value,
  accept,
  onChangeText,
  onFocus,
  onBlur,
  style,
  ...rest
}: Props) {
  const theme = useTheme();
  const [focused, setFocused] = useState(false);
  const [text, setText] = useState(value);
  /** What the parent holds, then what it was told since and has not echoed yet. */
  const [known, setKnown] = useState<readonly string[]>([value]);

  if (known[0] !== value) {
    // Adjusting state during render is React's pattern for this; it runs before drawing.
    const echo = known.indexOf(value);
    if (echo === -1) setText(value);
    setKnown(echo === -1 ? [value] : known.slice(echo));
  }

  // Paper draws the label beside the field, so a screen reader would only say "edit box". Once
  // something is typed Android reads that, and a spoken name would take its place.
  const name = typeof rest.label === 'string' ? rest.label : rest.placeholder;
  const spoken = Platform.OS === 'web' || text === '' ? name : undefined;

  return (
    <TextInput
      {...rest}
      accessibilityLabel={rest.accessibilityLabel ?? spoken}
      mode="flat"
      underlineStyle={styles.noUnderline}
      style={[
        styles.field,
        rest.multiline ? styles.long : styles.pill,
        {
          backgroundColor: theme.colors.surfaceVariant,
          borderColor: rest.error
            ? theme.colors.error
            : focused
              ? theme.colors.primary
              : theme.colors.outlineVariant,
        },
        style,
      ]}
      contentStyle={rest.label ? undefined : styles.noLabel}
      onFocus={(event) => {
        setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      value={text}
      onChangeText={(typed) => {
        const next = accept ? accept(typed) : typed;
        setText(next);
        setKnown(([held = next, ...waiting]) => [held, ...waiting.slice(-ECHO_MEMORY), next]);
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

/** Every corner by name: Paper sets the top ones itself, and those would win over `borderRadius`. */
const corners = (size: number) => ({
  borderTopLeftRadius: size,
  borderTopRightRadius: size,
  borderBottomLeftRadius: size,
  borderBottomRightRadius: size,
});

const styles = StyleSheet.create({
  field: { borderWidth: 1.5, overflow: 'hidden', paddingHorizontal: spacing.md + 2 },
  pill: corners(radius.full),
  long: corners(radius.lg),
  noUnderline: { display: 'none' },
  // Without a label the text sits in the middle, also in a field that grows with its text.
  noLabel: { paddingTop: 12, paddingBottom: 12, textAlignVertical: 'center' },
});
