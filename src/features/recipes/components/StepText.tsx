import { StyleSheet, View, type TextStyle } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';

import { foodIcon } from '@/features/pantry/foodIcons';
import { radius, spacing } from '@/theme';

import { findMentions, flowPieces, type Mentions } from '../mentions';

/** `list` for the recipe page, `cook` for the large text of cooking mode. */
const SIZES = {
  list: { fontSize: 16, lineHeight: 26 },
  cook: { fontSize: 26, lineHeight: 40 },
} as const;

type Props = {
  children: string;
  /** Null: no marks. */
  mentions: Mentions | null;
  size?: keyof typeof SIZES;
  testID?: string;
};

/** The text of a step, with the ingredients it mentions as pills with their icon. */
export function StepText({ children, mentions, size = 'list', testID }: Props) {
  const theme = useTheme();
  const type: TextStyle = {
    ...SIZES[size],
    letterSpacing: 0,
    color: theme.colors.onBackground,
  };
  const parts = mentions ? findMentions(children, mentions) : [];
  if (!parts.some((part) => part.food)) {
    return (
      <Text style={type} testID={testID}>
        {children}
      </Text>
    );
  }
  const pill = theme.colors.onSecondaryContainer;
  return (
    // Read out as one sentence, not word by word.
    <View style={styles.flow} accessible accessibilityLabel={children} testID={testID}>
      {flowPieces(parts).map((piece, index) => {
        if (piece.kind === 'break') return <View key={index} style={styles.break} />;
        if (piece.kind === 'word') {
          return (
            <Text key={index} style={type}>
              {piece.text}
            </Text>
          );
        }
        return (
          <View key={index} style={[styles.food, piece.space && { marginRight: spacing.xs }]}>
            {piece.before ? <Text style={type}>{piece.before}</Text> : null}
            <View
              style={[styles.pill, { backgroundColor: theme.colors.secondaryContainer }]}
              testID={`mention-${piece.food.id}`}
            >
              <Icon
                source={foodIcon(piece.food.category)}
                size={SIZES[size].fontSize}
                color={pill}
              />
              <Text style={[type, styles.name, { color: pill }]}>{piece.text}</Text>
            </View>
            {piece.after ? <Text style={type}>{piece.after}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  flow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', rowGap: 2 },
  break: { width: '100%', height: spacing.xs },
  food: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 7,
    borderRadius: radius.md,
    flexShrink: 1,
  },
  name: { fontWeight: '600', flexShrink: 1 },
});
