// One dish in the overview: a large photo, the title, and a quiet line of facts. A variant is
// not a second card: the original carries a small pill with the number of variants. Cards are
// laid out two (three on wide screens) to a row by the list.
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { CroppedImage } from '@/features/photos/CroppedImage';
import { resolvePhotoUri } from '@/lib/photoFiles';
import { palette, radius, spacing } from '@/theme';
import { Overline, type RowProps } from '@/ui';
import type { OverviewEntry } from '../groupVariants';
import { useRecipeFormat } from '../useRecipeFormat';
import { useTerms } from '../useTerms';

type Props = {
  entry: OverviewEntry;
  /** Opening, and selecting where the list offers it (useSelection). */
  row: Pick<RowProps, 'onPress'> & Partial<RowProps>;
  /** While selecting: whether this one is selected. */
  marked?: boolean;
  /** Shows the original and its variants; without it the pill is only a label. */
  onVariants?: () => void;
};

export function RecipeCard({ entry, row, marked, onVariants }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { formatMinutes } = useRecipeFormat();
  const { shortLabel } = useTerms();
  const { recipe } = entry;

  const totalMin = (recipe.prepMin ?? 0) + (recipe.cookMin ?? 0) + (recipe.restMin ?? 0);
  const facts = [recipe.cuisine, recipe.course]
    .map((id) => id && shortLabel(id))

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

  const pillContent = (
    <>
      <Icon source="source-branch" size={12} color={palette.white} />
      <Text variant="labelSmall" style={styles.badgeText} numberOfLines={1}>
        {pill}
      </Text>
    </>
  );
  // While selecting, a tap anywhere on the card selects it.
  const opensVariants = onVariants && marked === undefined && !entry.isLoneVariant;

  const card = (
    <Pressable
      {...row}
      testID={`recipe-${recipe.id}`}
      accessibilityRole={marked === undefined ? 'button' : 'checkbox'}
      accessibilityState={marked === undefined ? {} : { checked: marked }}
      accessibilityLabel={[recipe.title, recipe.otherTitle, pill].filter(Boolean).join(', ')}
    >
      <View>
        <View style={[styles.photo, { backgroundColor: theme.colors.surfaceVariant }]}>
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
              aspect={6 / 5}
            />
          ) : (
            <View style={[styles.placeholder, { backgroundColor: theme.colors.primaryContainer }]}>
              {/* While selecting, the tick is in the same place. */}
              {marked === undefined ? (
                <Icon
                  source="silverware-fork-knife"
                  size={32}
                  color={theme.colors.onPrimaryContainer}
                />
              ) : null}
            </View>
          )}
          {marked !== undefined ? (
            <View
              style={[
                StyleSheet.absoluteFill,
                styles.mark,
                marked && { borderColor: theme.colors.primary, borderWidth: 3 },
                marked && styles.marked,
              ]}
            >
              <Icon
                source={marked ? 'check-circle' : 'circle-outline'}
                size={32}
                color={palette.white}
              />
            </View>
          ) : null}
          {recipe.isFavorite ? (
            <View
              style={[styles.badge, styles.round, styles.topRight]}
              accessibilityLabel={t('list.favorite')}
            >
              <Icon source="star" size={16} color={palette.amberLight} />
            </View>
          ) : null}
          {pill && !opensVariants ? (
            <View style={[styles.badge, styles.topLeft]} testID={`variant-pill-${recipe.id}`}>
              {pillContent}
            </View>
          ) : null}
          {totalMin > 0 ? (
            <View style={[styles.badge, styles.bottomLeft]}>
              <Icon source="clock-outline" size={14} color={palette.white} />
              <Text variant="labelSmall" style={styles.badgeText}>
                {formatMinutes(totalMin)}
              </Text>
            </View>
          ) : null}
        </View>
        <View style={styles.body}>
          {recipe.otherTitle ? <Overline numberOfLines={1}>{recipe.otherTitle}</Overline> : null}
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
        </View>
      </View>
    </Pressable>
  );

  return (
    <View style={styles.pressable}>
      {card}
      {/* Beside the card, not in it: a button inside a button is lost to screen readers. */}
      {pill && opensVariants ? (
        <Pressable
          onPress={onVariants}
          onLongPress={row.onLongPress}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={`${recipe.title}, ${pill}`}
          style={[styles.badge, styles.topLeft]}
          testID={`variant-pill-${recipe.id}`}
        >
          {pillContent}
          <Icon source="chevron-down" size={14} color={palette.white} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  mark: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    backgroundColor: 'rgba(0, 0, 0, 0.3)',
  },
  marked: { backgroundColor: 'rgba(0, 0, 0, 0.5)' },
  pressable: { flex: 1, margin: spacing.xs },
  photo: { borderRadius: radius.md, overflow: 'hidden' },
  placeholder: { aspectRatio: 6 / 5, alignItems: 'center', justifyContent: 'center' },
  // Room for a title of two lines, so the cards of a row end at the same height.
  body: { paddingHorizontal: spacing.xs, paddingTop: spacing.sm, minHeight: 72, gap: 2 },
  // On the photo: dark glass reads on any picture, in light and dark mode.
  badge: {
    position: 'absolute',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
  },
  round: { paddingHorizontal: 6, paddingVertical: 6 },
  badgeText: { color: palette.white, flexShrink: 1 },
  topRight: { top: spacing.sm, right: spacing.sm },
  topLeft: { top: spacing.sm, left: spacing.sm, maxWidth: '75%' },
  bottomLeft: { bottom: spacing.sm, left: spacing.sm },
});
