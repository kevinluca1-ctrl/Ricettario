import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { RecipeSummary } from '@/db/repositories/recipes';
import { CroppedImage } from '@/features/photos/CroppedImage';
import { resolvePhotoUri } from '@/lib/photoFiles';
import { radius, spacing } from '@/theme';
import { useRecipeFormat } from '../useRecipeFormat';
import { useTerms } from '../useTerms';

type Props = { recipe: RecipeSummary; onPress: () => void };

export function RecipeListItem({ recipe, onPress }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { formatMinutes } = useRecipeFormat();
  const { label } = useTerms();

  const totalMin = (recipe.prepMin ?? 0) + (recipe.cookMin ?? 0) + (recipe.restMin ?? 0);
  const meta = [
    recipe.cuisine && label(recipe.cuisine),
    recipe.course && label(recipe.course),
    totalMin > 0 ? formatMinutes(totalMin) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable onPress={onPress} testID={`recipe-${recipe.id}`}>
      <Surface style={styles.card} elevation={0} mode="flat">
        {recipe.coverUri ? (
          <CroppedImage
            uri={resolvePhotoUri(recipe.coverThumbUri ?? recipe.coverUri)}
            fallbackUri={resolvePhotoUri(recipe.coverUri)}
            size={{ width: recipe.coverWidth, height: recipe.coverHeight }}
            crop={
              recipe.coverCropX !== null &&
              recipe.coverCropY !== null &&
              recipe.coverCropW !== null &&
              recipe.coverCropH !== null
                ? {
                    x: recipe.coverCropX,
                    y: recipe.coverCropY,
                    w: recipe.coverCropW,
                    h: recipe.coverCropH,
                  }
                : null
            }
            aspect={1}
            style={styles.thumb}
          />
        ) : (
          <View style={[styles.thumb, { backgroundColor: theme.colors.surfaceVariant }]}>
            <Icon source="silverware-fork-knife" size={28} color={theme.colors.onSurfaceVariant} />
          </View>
        )}
        <View style={styles.body}>
          <Text variant="titleMedium" numberOfLines={2}>
            {recipe.title}
          </Text>
          {meta ? (
            <Text
              variant="bodySmall"
              style={{ color: theme.colors.onSurfaceVariant }}
              numberOfLines={1}
            >
              {meta}
            </Text>
          ) : null}
          {recipe.parentRecipeId || recipe.variantType ? (
            <Text variant="labelSmall" style={{ color: theme.colors.secondary }}>
              {t('list.variant')}
            </Text>
          ) : null}
        </View>
        {recipe.isFavorite ? <Icon source="star" size={20} color={theme.colors.primary} /> : null}
      </Surface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  thumb: {
    width: 64,
    height: 64,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  body: { flex: 1, gap: 2 },
});
