import { StyleSheet } from 'react-native';
import { Searchbar, useTheme } from 'react-native-paper';

import { radius } from '@/theme';

type Props = {
  value: string;
  placeholder: string;
  onChangeText: (text: string) => void;
  testID?: string;
};

/** The same search field on every list. */
export function SearchField({ value, placeholder, onChangeText, testID }: Props) {
  const theme = useTheme();
  return (
    <Searchbar
      placeholder={placeholder}
      value={value}
      elevation={0}
      onChangeText={onChangeText}
      maxLength={200}
      returnKeyType="search"
      style={[
        styles.field,
        {
          backgroundColor: theme.colors.surfaceVariant,
          borderColor: theme.colors.outlineVariant,
        },
      ]}
      inputStyle={styles.input}
      placeholderTextColor={theme.colors.onSurfaceVariant}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  field: { borderRadius: radius.full, height: 48, borderWidth: 1.5 },
  input: { minHeight: 45, fontSize: 16 },
});
