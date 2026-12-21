import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { List, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { RecipeDetail } from '@/db/repositories/recipes';
import { useAtlas } from '@/features/atlas/useAtlas';
import { spacing } from '@/theme';
import { Chip } from '@/ui';

/**
 * "More about this dish", one tap deeper than the recipe card: variant links,
 * origin, local name, themes and source (CLAUDE.md: the card stays simple).
 */
export function RecipeMoreInfo({ detail }: { detail: RecipeDetail }) {
  const { t } = useTranslation('recipes');
  const { t: tAtlas } = useTranslation('atlas');
  const { placePath, themeName } = useAtlas();
  const { recipe } = detail;
  const primaryOrigin = detail.origins.find((origin) => origin.role === 'primary');
  const popularIn = detail.origins.filter((origin) => origin.role === 'popular_in');
  const hasMore = !!(
    recipe.dishLocalName ||
    recipe.sourceAttribution ||
    detail.origins.length > 0 ||
    detail.themeIds.length > 0 ||
    detail.parent ||
    detail.variants.length > 0
  );
  if (!hasMore) return null;

  return (
    <List.Accordion
      title={t('detail.more')}
      left={(props) => <List.Icon {...props} icon="book-open-page-variant-outline" />}
    >
      {detail.parent ? (
        <List.Item
          title={detail.parent.title}
          description={
            recipe.variantSummary
              ? `${t('detail.variantOf')} · ${recipe.variantSummary}`
              : t('detail.variantOf')
          }
          descriptionNumberOfLines={3}
          left={(props) => <List.Icon {...props} icon="source-branch" />}
          right={(props) => <List.Icon {...props} icon="chevron-right" />}
          onPress={() =>
            detail.parent &&
            router.push({ pathname: '/recipe/[id]', params: { id: detail.parent.id } })
          }
          testID="open-parent"
        />
      ) : null}
      {detail.variants.map((variant) => (
        <List.Item
          key={variant.id}
          title={variant.title}
          description={t('detail.variants')}
          left={(props) => <List.Icon {...props} icon="source-fork" />}
          right={(props) => <List.Icon {...props} icon="chevron-right" />}
          onPress={() => router.push({ pathname: '/recipe/[id]', params: { id: variant.id } })}
        />
      ))}
      {primaryOrigin ? (
        <List.Item
          title={placePath(primaryOrigin.placeId)}
          description={tAtlas('detail.origin')}
          titleNumberOfLines={3}
          left={(props) => <List.Icon {...props} icon="map-marker-outline" />}
        />
      ) : null}
      {popularIn.length > 0 ? (
        <List.Item
          title={popularIn.map((origin) => placePath(origin.placeId)).join('\n')}
          description={tAtlas('detail.popularIn')}
          titleNumberOfLines={8}
          left={(props) => <List.Icon {...props} icon="map-marker-multiple-outline" />}
        />
      ) : null}
      {recipe.dishLocalName ? (
        <List.Item
          title={recipe.dishLocalName}
          description={t('detail.localName')}
          left={(props) => <List.Icon {...props} icon="translate" />}
        />
      ) : null}
      {detail.themeIds.length > 0 ? (
        <View style={styles.accordionChips}>
          <Text variant="labelLarge">{tAtlas('detail.themes')}</Text>
          <View style={styles.chips}>
            {detail.themeIds.map((id) => (
              <Chip key={id} compact>
                {themeName(id)}
              </Chip>
            ))}
          </View>
        </View>
      ) : null}
      {recipe.sourceAttribution ? (
        <List.Item
          title={recipe.sourceAttribution}
          description={t('detail.source')}
          left={(props) => <List.Icon {...props} icon="book-outline" />}
        />
      ) : null}
    </List.Accordion>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  accordionChips: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
});
