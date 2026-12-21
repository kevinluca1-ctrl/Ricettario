import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { alsoKnownAs, type FamilyView } from '@/db/repositories/families';
import type { RecipeRow } from '@/db/repositories/recipes';
import { spacing } from '@/theme';

/**
 * One line under the title: the dish's other names in its family. Everything else about the
 * family (origin, differences) is one tap deeper, on the family screen.
 */
export function AlsoKnownAs({ recipe, family }: { recipe: RecipeRow; family: FamilyView | null }) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  if (!family) return null;
  const names = alsoKnownAs(family, recipe);
  if (names.length === 0) return null;
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/recipe/[id]/family', params: { id: recipe.id } })}
      accessibilityRole="button"
      accessibilityLabel={t('family.open')}
      testID="also-known-as"
    >
      <Text
        variant="bodyMedium"
        numberOfLines={1}
        style={[styles.line, { color: theme.colors.onSurfaceVariant }]}
      >
        {`${t('family.alsoKnownAs')}: ${names.join(', ')}`}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  line: { fontStyle: 'italic', paddingHorizontal: spacing.md, paddingTop: spacing.sm },
});
