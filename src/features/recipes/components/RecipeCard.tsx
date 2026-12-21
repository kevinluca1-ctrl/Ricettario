// One dish in the overview: a large photo, the title, and a quiet line of facts. A variant is
// not a second card: the original carries a small pill with the number of variants. Cards are
// laid out two (three on wide screens) to a row by the list.
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { CroppedImage } from '@/features/photos/CroppedImage';
import { resolvePhotoUri } from '@/lib/photoFiles';
import { radius, spacing } from '@/theme';
import type { OverviewEntry } from '../groupVariants';
import { useRecipeFormat } from '../useRecipeFormat';
import { useTerms } from '../useTerms';

type Props = { entry: OverviewEntry; onPress: () => void };

export function RecipeCard({ entry, onPress }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { formatMinutes } = useRecipeFormat();
  const { label } = useTerms();
  const { recipe } = entry;

  const totalMin = (recipe.prepMin ?? 0) + (recipe.cookMin ?? 0) + (recipe.restMin ?? 0);
  const facts = [recipe.cuisine && label(recipe.cuisine), recipe.course && label(recipe.course)]
    .filter(Boolean)
    .join(' · ');
  const pill =
    entry.variantCount > 0
      ? t('list.variantCount', { count: entry.variantCount })
      : entry.variantOf
        ? t('list.variantOf', { title: entry.variantOf })
        : entry.isLoneVariant
          ? t('list.variant')
          : null;

  return (
    <Pressable
      onPress={onPress}
      testID={`recipe-${recipe.id}`}
      style={styles.pressable}
      accessibilityRole="button"
      accessibilityLabel={[recipe.title, pill].filter(Boolean).join(', ')}
    >
      <Surface style={styles.card} elevation={1}>
        <View>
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
              aspect={4 / 3}
            />
          ) : (
            <View style={[styles.placeholder, { backgroundColor: theme.colors.primaryContainer }]}>
              <Icon
                source="silverware-fork-knife"
                size={32}
                color={theme.colors.onPrimaryContainer}
              />
            </View>
          )}
          {recipe.isFavorite ? (
            <View
              style={[styles.badge, styles.topRight, { backgroundColor: theme.colors.surface }]}
              accessibilityLabel={t('list.favorite')}
            >
              <Icon source="star" size={16} color={theme.colors.primary} />
            </View>
          ) : null}
          {totalMin > 0 ? (
            <View
              style={[styles.badge, styles.bottomLeft, { backgroundColor: theme.colors.surface }]}
            >
              <Icon source="clock-outline" size={14} color={theme.colors.onSurface} />
              <Text variant="labelSmall" style={{ color: theme.colors.onSurface }}>
                {formatMinutes(totalMin)}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.body}>
          <Text variant="titleSmall" numberOfLines={2}>
            {recipe.title}
          </Text>
          {facts ? (
            <Text
              variant="bodySmall"
              style={{ color: theme.colors.onSurfaceVariant }}
              numberOfLines={1}
            >
              {facts}
            </Text>
          ) : null}
          {pill ? (
            <View
              style={[styles.pill, { backgroundColor: theme.colors.secondaryContainer }]}
              testID={`variant-pill-${recipe.id}`}
            >
              <Icon source="source-branch" size={12} color={theme.colors.onSecondaryContainer} />
              <Text
                variant="labelSmall"
                style={{ color: theme.colors.onSecondaryContainer }}
                numberOfLines={1}
              >
                {pill}
              </Text>
            </View>
          ) : null}
        </View>
      </Surface>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressable: { flex: 1, margin: spacing.xs },
  card: { borderRadius: radius.md, overflow: 'hidden' },
  placeholder: { aspectRatio: 4 / 3, alignItems: 'center', justifyContent: 'center' },
  body: { padding: spacing.sm, gap: 2 },
  badge: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: radius.lg,
  },
  topRight: { top: spacing.sm, right: spacing.sm },
  bottomLeft: { bottom: spacing.sm, left: spacing.sm },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    marginTop: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.lg,
    maxWidth: '100%',
  },
});
