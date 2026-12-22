import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { titlesOf, type RecipeDetail } from '@/db/repositories/recipes';
import { useTitleChoice } from '@/features/titles/useTitles';
import { useAtlas } from '@/features/atlas/useAtlas';
import { spacing } from '@/theme';
import { Card, Chip, ListRow } from '@/ui';

const LINE_BREAK = '\n';

/**
 * "More about this dish", one tap deeper than the recipe card: variant links,
 * origin, local name, themes and source (CLAUDE.md: the card stays simple).
 */
export function RecipeMoreInfo({ detail }: { detail: RecipeDetail }) {
  const { t } = useTranslation('recipes');
  const { t: tAtlas } = useTranslation('atlas');
  const { placePath, themeName } = useAtlas();
  const [open, setOpen] = useState(false);
  const { recipe, parent, variants } = detail;
  const choice = useTitleChoice();
  const linked = useDbQuery(
    useCallback(
      (db) =>
        titlesOf(
          db,
          [parent, ...variants].flatMap((link) => link?.id ?? []),
          choice,
        ),
      [parent, variants, choice],
    ),
  );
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

  const origins = [
    primaryOrigin
      ? {
          key: 'origin',
          icon: 'map-marker-outline',
          title: placePath(primaryOrigin.placeId),
          note: tAtlas('detail.origin'),
          placeId: primaryOrigin.placeId,
        }
      : null,
    popularIn.length > 0
      ? {
          key: 'popular',
          icon: 'map-marker-multiple-outline',
          title: popularIn.map((origin) => placePath(origin.placeId)).join(LINE_BREAK),
          note: tAtlas('detail.popularIn'),
          placeId: null,
        }
      : null,
    recipe.dishLocalName
      ? {
          key: 'name',
          icon: 'translate',
          title: recipe.dishLocalName,
          note: t('detail.localName'),
          placeId: null,
        }
      : null,
    recipe.sourceAttribution
      ? {
          key: 'source',
          icon: 'book-outline',
          title: recipe.sourceAttribution,
          note: t('detail.source'),
          placeId: null,
        }
      : null,
  ].filter((row) => row !== null);

  return (
    <View style={styles.wrap}>
      <Card>
        <ListRow
          plain
          icon="book-open-page-variant-outline"
          title={t('detail.more')}
          expanded={open}
          onPress={() => setOpen((value) => !value)}
          testID="recipe-more"
        />
        {open ? (
          <>
            {detail.parent ? (
              <ListRow
                divider
                icon="source-branch"
                title={linked.get(detail.parent.id)?.title ?? detail.parent.title}
                overline={linked.get(detail.parent.id)?.otherTitle}
                description={
                  recipe.variantSummary
                    ? `${t('detail.variantOf')} · ${recipe.variantSummary}`
                    : t('detail.variantOf')
                }
                onPress={() => detail.parent && openRecipe(detail.parent.id)}
                testID="open-parent"
              />
            ) : null}
            {detail.variants.map((variant) => (
              <ListRow
                key={variant.id}
                divider
                icon="source-fork"
                title={linked.get(variant.id)?.title ?? variant.title}
                overline={linked.get(variant.id)?.otherTitle}
                description={t('detail.variants')}
                onPress={() => openRecipe(variant.id)}
              />
            ))}
            {origins.map((row) => (
              <ListRow
                key={row.key}
                divider
                icon={row.icon}
                title={row.title}
                description={row.note}
                onPress={
                  row.placeId
                    ? () =>
                        router.push({
                          pathname: '/discover/[kind]/[id]',
                          params: { kind: 'place', id: row.placeId },
                        })
                    : undefined
                }
              />
            ))}
            {detail.themeIds.length > 0 ? (
              <View style={styles.themes}>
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
          </>
        ) : null}
      </Card>
    </View>
  );
}

function openRecipe(id: string) {
  router.push({ pathname: '/recipe/[id]', params: { id } });
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  wrap: { paddingHorizontal: spacing.md, paddingTop: spacing.lg },
  themes: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.sm },
});
