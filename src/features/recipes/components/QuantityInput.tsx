import { useEffect, useRef, type ComponentProps } from 'react';
import { StyleSheet, View } from 'react-native';

import { StableTextInput } from '@/components/StableTextInput';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Chip } from '@/ui';

import { FRACTION_CHIPS, quantityChars, tidyQuantity, withFraction } from '../format';

type Props = Omit<
  ComponentProps<typeof StableTextInput>,
  'accept' | 'keyboardType' | 'onBlur' | 'onChangeText'
> & {
  onChangeText: (text: string) => void;
  unit?: string | null;
};

/**
 * The field for an amount, the same everywhere: no letters, and "1/2", "0.5" or "0,5" stands as
 * "½" once the field is left. Read it with `parseQuantity`.
 */
export function QuantityInput({ value, onChangeText, unit = null, ...rest }: Props) {
  const { language } = useLanguage();
  // The parent hears of a letter a moment later than the field shows it.
  const typed = useRef(value);
  useEffect(() => {
    typed.current = value;
  }, [value]);
  return (
    <StableTextInput
      {...rest}
      value={value}
      keyboardType="decimal-pad"
      accept={quantityChars}
      onChangeText={(text) => {
        typed.current = text;
        onChangeText(text);
      }}
      onBlur={() => {
        const tidy = tidyQuantity(typed.current, unit, language);
        if (tidy !== typed.current) onChangeText(tidy);
      }}
    />
  );
}

/** ¼ ½ ¾ for a tap: the number keyboard of a phone has neither these signs nor a slash. */
export function FractionChips({
  value,
  onChange,
}: {
  value: string;
  onChange: (text: string) => void;
}) {
  return (
    <View style={styles.chips}>
      {FRACTION_CHIPS.map((sign) => (
        <Chip
          key={sign}
          selected={value.trim().endsWith(sign)}
          onPress={() => onChange(withFraction(value, sign))}
          testID={`fraction-${sign}`}
        >
          {sign}
        </Chip>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', gap: spacing.sm },
});
