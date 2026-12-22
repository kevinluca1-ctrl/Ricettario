import { StyleSheet } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

type Props = { children: string; numberOfLines?: number; testID?: string };

/** Small capitals above a title: the other name of a dish. */
export function Overline({ children, numberOfLines, testID }: Props) {
  const theme = useTheme();
  return (
    <Text
      variant="labelSmall"
      numberOfLines={numberOfLines}
      style={[styles.text, { color: theme.colors.onSurfaceVariant }]}
      // Some screen readers spell capitals out letter by letter.
      accessibilityLabel={children}
      testID={testID}
    >
      {children}
    </Text>
  );
}

const styles = StyleSheet.create({ text: { textTransform: 'uppercase', letterSpacing: 0.6 } });
