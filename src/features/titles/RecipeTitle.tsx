import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';

import { Overline } from '@/ui';

import type { RecipeTitles } from './titles';

type Props = { titles: RecipeTitles; variant?: 'titleMedium' | 'titleLarge' | 'headlineMedium' };

/** Both names of a recipe: the preferred one large, the other above it in small capitals. */
export function RecipeTitle({ titles, variant = 'titleLarge' }: Props) {
  const bar = variant === 'titleMedium';
  return (
    <View style={bar ? styles.bar : null}>
      {titles.otherTitle ? (
        <Overline numberOfLines={bar ? 1 : undefined} testID="other-title">
          {titles.otherTitle}
        </Overline>
      ) : null}
      <Text variant={variant} numberOfLines={bar ? 1 : undefined} testID="recipe-title">
        {titles.title}
      </Text>
    </View>
  );
}

// Room for the buttons on both sides of a screen's bar.
const styles = StyleSheet.create({ bar: { maxWidth: 230 } });
