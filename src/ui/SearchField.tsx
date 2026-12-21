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
      style={[styles.field, { backgroundColor: theme.colors.surfaceVariant }]}
      inputStyle={styles.input}
      placeholderTextColor={theme.colors.onSurfaceVariant}
      testID={testID}
    />
  );
}

const styles = StyleSheet.create({
  field: { borderRadius: radius.full, height: 48 },
  input: { minHeight: 48, fontSize: 16 },
});
