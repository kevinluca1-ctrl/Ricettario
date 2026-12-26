import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { RecipeRow } from '@/db/repositories/recipes';
import type { TermRow } from '@/db/repositories/terms';
import { RecipeTitle } from '@/features/titles/RecipeTitle';
import type { RecipeTitles } from '@/features/titles/titles';
import { radius, spacing } from '@/theme';
import { Pill, PILL_GAP, PILL_ICON_SIZE, usePillIconColor } from '@/ui';
import { formatNumber } from '../format';
import { termIcon } from '../termIcons';
import { ServingSize } from './ServingSize';
import { TermGlyph } from './TermGlyph';
import { useRecipeFormat } from '../useRecipeFormat';
import { useTerms } from '../useTerms';

/** Tags shown before "+N". Two short lines on a phone. */
const VISIBLE_TAGS = 6;

const SPICE_ICONS = {
  1: 'chili-mild-outline',
  2: 'chili-mild',
  3: 'chili-medium',
  4: 'chili-hot',
  5: 'fire',
} as const;

const DIFFICULTY_ICONS = {
  easy: 'signal-cellular-1',
  medium: 'signal-cellular-2',
  hard: 'signal-cellular-3',
} as const;

/**
 * Top of the recipe card: cuisine and course as one line, the title, a compact
 * facts panel (time, difficulty, servings) and small tag pills.
 */
export function RecipeHeader({
  recipe,
  titles,
  variants,
}: {
  recipe: RecipeRow;
  titles?: RecipeTitles;
  /** The strip with the original and its variants; it names the kind, so the badge goes. */
  variants?: ReactNode;
}) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language, formatMinutes } = useRecipeFormat();
  const { byId, label } = useTerms();
  const [showAllTags, setShowAllTags] = useState(false);

  const termFor = (id: string): Pick<TermRow, 'id' | 'kind' | 'group'> =>
    byId.get(id) ?? {
      id,
      kind: id.startsWith('cuisine.') ? 'cuisine' : id.startsWith('course.') ? 'course' : 'tag',
      group: null,
    };

  const classification = [recipe.cuisine, recipe.course].filter((id): id is string => !!id);

  // Library order (effort, occasion, technique, character, main ingredient), custom tags last.
  const rank = (term: TermRow | undefined) => (term?.isSeeded ? term.sortOrder : 10_000);
  const tags = [...recipe.tags].sort((a, b) => rank(byId.get(a)) - rank(byId.get(b)));
  const hiddenCount = Math.max(0, tags.length - VISIBLE_TAGS);
  const visibleTags = showAllTags || hiddenCount <= 1 ? tags : tags.slice(0, VISIBLE_TAGS);

  const parts = (
    [
      ['prep', recipe.prepMin],
      ['cook', recipe.cookMin],
      ['rest', recipe.restMin],
    ] as const
  ).filter((entry): entry is readonly ['prep' | 'cook' | 'rest', number] => !!entry[1]);
  const totalMin = parts.reduce((sum, [, minutes]) => sum + minutes, 0);

  // Four facts in one row would cut their words off: two rows of two then.
  const twoRows = totalMin > 0 && recipe.difficulty !== null && recipe.spiceLevel !== null;
  const badge = variants ? null : recipe.variantType;
  const muted = theme.colors.onSurfaceVariant;
  const pillIcon = usePillIconColor();

  return (
    <View style={styles.header}>
      {classification.length > 0 || badge ? (
        <View style={styles.eyebrow}>
          {classification.map((id, index) => (
            <View key={id} style={styles.eyebrowItem}>
              {index > 0 ? <Text style={[styles.dot, { color: muted }]}>·</Text> : null}
              <TermGlyph icon={termIcon(termFor(id))} size={16} color={theme.colors.secondary} />
              <Text variant="labelLarge" style={{ color: theme.colors.secondary }}>
                {label(id)}
              </Text>
            </View>
          ))}
          {badge ? (
            <View style={styles.eyebrowItem}>
              {classification.length > 0 ? (
                <Text style={[styles.dot, { color: muted }]}>·</Text>
              ) : null}
              <Icon source="source-branch" size={16} color={theme.colors.primary} />
              <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
                {t('detail.variantBadge', { type: t(`variant.types.${badge}`) })}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <RecipeTitle
        variant="headlineMedium"
        titles={titles ?? { title: recipe.title, otherTitle: null }}
      />
      {recipe.description ? (
        <Text variant="bodyLarge" style={{ color: muted }}>
          {recipe.description}
        </Text>
      ) : null}

      {variants}

      <Surface
        mode="flat"
        elevation={0}
        style={[
          styles.facts,
          twoRows && styles.factsWrap,
          { backgroundColor: theme.colors.surfaceVariant },
        ]}
      >
        {totalMin > 0 ? (
          <Fact
            half={twoRows}
            icon="clock-outline"
            value={formatMinutes(totalMin)}
            caption={
              parts.length > 1
                ? parts
                    .map(([kind, minutes]) => `${t(`detail.short.${kind}`)} ${minutes}`)
                    .join(' · ')
                : t(`detail.${parts[0]?.[0] ?? 'prep'}`)
            }
            wide
          />
        ) : null}
        {recipe.difficulty ? (
          <Fact
            half={twoRows}
            icon={DIFFICULTY_ICONS[recipe.difficulty]}
            value={t(`difficulty.${recipe.difficulty}`)}
            caption={t('detail.facts.difficulty')}
          />
        ) : null}
        {recipe.spiceLevel ? (
          <Fact
            half={twoRows}
            icon={SPICE_ICONS[recipe.spiceLevel]}
            value={t(`spice.names.${recipe.spiceLevel}`)}
            caption={t('spice.caption', { level: recipe.spiceLevel })}
          />
        ) : null}
        <Fact
          half={twoRows}
          icon="account-group-outline"
          value={formatNumber(recipe.servingsBase, language)}
          caption={t('detail.facts.servings', { count: recipe.servingsBase })}
        />
      </Surface>
      {recipe.yieldNote ? (
        <Text variant="bodySmall" style={{ color: muted }}>
          {recipe.yieldNote}
        </Text>
      ) : null}
      <ServingSize size={recipe.servingSize} />

      {tags.length > 0 ? (
        <View style={styles.tags}>
          {visibleTags.map((id) => (
            <Pill
              key={id}
              label={label(id)}
              icon={
                <TermGlyph icon={termIcon(termFor(id))} size={PILL_ICON_SIZE} color={pillIcon} />
              }
            />
          ))}
          {hiddenCount > 1 ? (
            <Pill
              variant="outline"
              label={
                showAllTags ? t('detail.tagsLess') : t('detail.tagsMore', { count: hiddenCount })
              }
              onPress={() => setShowAllTags((value) => !value)}
              testID="toggle-tags"
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Fact({
  icon,
  value,
  caption,
  wide,
  half,
}: {
  icon: string;
  value: string;
  caption: string;
  wide?: boolean;
  half?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.fact, wide && styles.factWide, half && styles.factHalf]}>
      <Icon source={icon} size={20} color={theme.colors.primary} />
      <Text variant="titleSmall" numberOfLines={1}>
        {value}
      </Text>
      <Text
        variant="labelSmall"
        numberOfLines={2}
        style={[styles.caption, { color: theme.colors.onSurfaceVariant }]}
      >
        {caption}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.lg, gap: 12 },
  eyebrow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', rowGap: 2 },
  eyebrowItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { marginHorizontal: spacing.sm },
  facts: {
    flexDirection: 'row',
    borderRadius: radius.md,
    paddingVertical: 12,
    paddingHorizontal: spacing.xs,
    marginTop: spacing.xs,
  },
  fact: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: spacing.xs },
  factsWrap: { flexWrap: 'wrap', rowGap: spacing.md },
  factWide: { flex: 1.6 },
  factHalf: { flexGrow: 0, flexShrink: 0, flexBasis: '50%' },
  caption: { textAlign: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: PILL_GAP },
});
