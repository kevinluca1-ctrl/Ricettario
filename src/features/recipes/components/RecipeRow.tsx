// One dish in the overview as a row: a small photo, the title and the facts. It says and does
// the same as the card (RecipeCard), so nobody has to learn the list anew.
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { palette, radius, spacing } from '@/theme';
import { ListRow, type RowProps } from '@/ui';
import type { OverviewEntry } from '../groupVariants';
import { useEntryTexts } from '../useEntryTexts';
import { VariantThumb } from './VariantThumb';

type Props = {
  entry: OverviewEntry;
  row: RowProps;
  /** While selecting: whether this one is selected. */
  marked?: boolean;
  /** Shows the original and its variants. */
  onVariants: () => void;
};

export function RecipeRow({ entry, row, marked, onVariants }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { recipe } = entry;
  const { time, kind, variants } = useEntryTexts(entry);
  // While selecting, a tap anywhere on the row selects it.
  const opensVariants = entry.variantCount > 0 && marked === undefined;

  return (
    <View
      style={[styles.line, { borderBottomColor: theme.colors.outlineVariant }]}
      testID="recipe-row"
    >
      <View style={styles.row}>
        <ListRow
          {...row}
          plain
          marked={marked}
          start={
            <VariantThumb
              cover={
                recipe.coverUri
                  ? {
                      uriLocal: recipe.coverUri,
                      thumbUri: recipe.coverThumbUri,
                      width: recipe.coverWidth,
                      height: recipe.coverHeight,
                      cropX: recipe.coverCropX,
                      cropY: recipe.coverCropY,
                      cropW: recipe.coverCropW,
                      cropH: recipe.coverCropH,
                    }
                  : null
              }
            />
          }
          overline={recipe.otherTitle}
          title={recipe.title}
          description={[time, ...kind, opensVariants ? null : variants].filter(Boolean).join(' · ')}
          end={
            recipe.isFavorite ? (
              <View accessibilityLabel={t('list.favorite')}>
                <Icon
                  source="star"
                  size={18}
                  color={theme.dark ? palette.amberLight : palette.amber}
                />
              </View>
            ) : undefined
          }
          testID={`recipe-${recipe.id}`}
        />
      </View>
      {/* Beside the row, not in it: a button inside a button is lost to screen readers. */}
      {opensVariants ? (
        <Pressable
          onPress={onVariants}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`${recipe.title}, ${variants}`}
          style={[styles.variants, { backgroundColor: theme.colors.secondaryContainer }]}
          testID={`variant-pill-${recipe.id}`}
        >
          <Icon source="source-branch" size={14} color={theme.colors.onSecondaryContainer} />
          <Text variant="labelMedium" style={{ color: theme.colors.onSecondaryContainer }}>
            {entry.variantCount}
          </Text>
          <Icon source="chevron-down" size={16} color={theme.colors.onSecondaryContainer} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  line: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  row: { flex: 1 },
  variants: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 32,
    paddingHorizontal: 10,
    marginRight: spacing.sm,
    borderRadius: radius.full,
  },
});
