import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import type { RecipeSummary } from '@/db/repositories/recipes';
import { RecipeCard } from '@/features/recipes/components/RecipeCard';
import { spacing } from '@/theme';

type Props = {
  items: readonly { recipe: RecipeSummary; note?: string }[];
  testID?: string;
};

/** Own recipes side by side, with a short line under each (what is missing). */
export function RecipeStrip({ items, testID }: Props) {
  const theme = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.strip}
      testID={testID}
    >
      {items.map(({ recipe, note }) => (
        <View key={recipe.id} style={styles.item}>
          <RecipeCard
            entry={{ recipe, variantCount: 0, variantOf: null, isLoneVariant: false }}
            row={{
              onPress: () => router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } }),
            }}
          />
          {note ? (
            <Text variant="labelMedium" style={[styles.note, { color: theme.colors.secondary }]}>
              {note}
            </Text>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { paddingHorizontal: 12, gap: spacing.xs },
  item: { width: 168 },
  note: { paddingHorizontal: spacing.sm },
});
