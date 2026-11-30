import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { RecipeRow } from '@/db/repositories/recipes';
import type { TermRow } from '@/db/repositories/terms';
import { radius, spacing } from '@/theme';
import { formatNumber } from '../format';
import { termIcon, type TermIcon } from '../termIcons';
import { useRecipeFormat } from '../useRecipeFormat';
import { useTerms } from '../useTerms';

/** Tags shown before "+N". Two short lines on a phone. */
const VISIBLE_TAGS = 6;

const DIFFICULTY_ICONS = {
  easy: 'signal-cellular-1',
  medium: 'signal-cellular-2',
  hard: 'signal-cellular-3',
} as const;

function TermGlyph({ icon, size, color }: { icon: TermIcon; size: number; color: string }) {
  if (icon.kind === 'emoji')
    return <Text style={{ fontSize: size - 2, lineHeight: size + 2 }}>{icon.value}</Text>;
  return <Icon source={icon.name} size={size} color={color} />;
}

/**
 * Top of the recipe card: cuisine and course as one line, the title, a compact
 * facts panel (time, difficulty, servings) and small tag pills.
 */
export function RecipeHeader({ recipe }: { recipe: RecipeRow }) {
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
  const tags = useMemo(
    () =>
      [...recipe.tags].sort((a, b) => {
        const ta = byId.get(a);
        const tb = byId.get(b);
        const rank = (term: TermRow | undefined) => (term?.isSeeded ? term.sortOrder : 10_000);
        return rank(ta) - rank(tb);
      }),
    [recipe.tags, byId],
  );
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

  const muted = theme.colors.onSurfaceVariant;

  return (
    <View style={styles.header}>
      {classification.length > 0 || recipe.variantType ? (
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
          {recipe.variantType ? (
            <View style={styles.eyebrowItem}>
              {classification.length > 0 ? (
                <Text style={[styles.dot, { color: muted }]}>·</Text>
              ) : null}
              <Icon source="source-branch" size={16} color={theme.colors.primary} />
              <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
                {t('detail.variantBadge', { type: t(`variant.types.${recipe.variantType}`) })}
              </Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <Text variant="headlineSmall">{recipe.title}</Text>
      {recipe.description ? (
        <Text variant="bodyLarge" style={{ color: muted }}>
          {recipe.description}
        </Text>
      ) : null}

      <Surface
        mode="flat"
        elevation={0}
        style={[styles.facts, { backgroundColor: theme.colors.surfaceVariant }]}
      >
        {totalMin > 0 ? (
          <Fact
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
            icon={DIFFICULTY_ICONS[recipe.difficulty]}
            value={t(`difficulty.${recipe.difficulty}`)}
            caption={t('detail.facts.difficulty')}
          />
        ) : null}
        <Fact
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

      {tags.length > 0 ? (
        <View style={styles.tags}>
          {visibleTags.map((id) => (
            <View
              key={id}
              style={[styles.pill, { backgroundColor: theme.colors.secondaryContainer }]}
            >
              <TermGlyph
                icon={termIcon(termFor(id))}
                size={14}
                color={theme.colors.onSecondaryContainer}
              />
              <Text style={[styles.pillText, { color: theme.colors.onSecondaryContainer }]}>
                {label(id)}
              </Text>
            </View>
          ))}
          {hiddenCount > 1 ? (
            <Pressable
              onPress={() => setShowAllTags((value) => !value)}
              style={[styles.pill, styles.morePill, { borderColor: theme.colors.outline }]}
              accessibilityRole="button"
              testID="toggle-tags"
            >
              <Text style={[styles.pillText, { color: muted }]}>
                {showAllTags ? t('detail.tagsLess') : t('detail.tagsMore', { count: hiddenCount })}
              </Text>
            </Pressable>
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
}: {
  icon: string;
  value: string;
  caption: string;
  wide?: boolean;
}) {
  const theme = useTheme();
  return (
    <View style={[styles.fact, wide && styles.factWide]}>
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
  header: { padding: spacing.md, gap: spacing.sm },
  eyebrow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', rowGap: 2 },
  eyebrowItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dot: { marginHorizontal: spacing.sm },
  facts: {
    flexDirection: 'row',
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.xs,
    marginTop: spacing.xs,
  },
  fact: { flex: 1, alignItems: 'center', gap: 2, paddingHorizontal: spacing.xs },
  factWide: { flex: 1.6 },
  caption: { textAlign: 'center' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.lg,
  },
  // Plain text style: Android clips the last letter and descenders of text with
  // letter spacing inside small containers ("Quic", "Budget" cut at the bottom).
  pillText: { fontSize: 13, lineHeight: 18, letterSpacing: 0, fontWeight: '500' },
  morePill: { borderWidth: StyleSheet.hairlineWidth, backgroundColor: 'transparent' },
});
