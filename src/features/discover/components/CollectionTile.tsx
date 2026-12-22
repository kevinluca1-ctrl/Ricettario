import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { localizedName } from '@/db/repositories/ingredients';
import { TermGlyph } from '@/features/recipes/components/TermGlyph';
import { termIcon } from '@/features/recipes/termIcons';
import { useLanguage } from '@/i18n/LanguageProvider';
import { radius, spacing } from '@/theme';

import type { CollectionGroup, CollectionRule } from '../collections';

const SIZE = 26;
/** One of the theme's container colours per kind of collection. */
const TONE: Record<CollectionGroup, 'primary' | 'secondary' | 'tertiary'> = {
  mine: 'primary',
  season: 'tertiary',
  cuisine: 'primary',
  food: 'secondary',
  time: 'secondary',
};

export function CollectionGlyph({ rule, color }: { rule: CollectionRule; color: string }) {
  if (rule.group !== 'cuisine') return <Icon source={rule.icon} size={SIZE} color={color} />;
  return (
    <TermGlyph
      icon={termIcon({ id: rule.id, kind: 'cuisine', group: null })}
      size={SIZE}
      color={color}
    />
  );
}

export const openCollection = (id: string) =>
  router.push({ pathname: '/discover/[kind]/[id]', params: { kind: 'collection', id } });

/** A collection on the Discover tab. */
export function CollectionTile({ rule, count }: { rule: CollectionRule; count: number }) {
  const { t } = useTranslation('discover');
  const { language } = useLanguage();
  const { colors } = useTheme();
  const [background, ink] = {
    primary: [colors.primaryContainer, colors.onPrimaryContainer],
    secondary: [colors.secondaryContainer, colors.onSecondaryContainer],
    tertiary: [colors.tertiaryContainer, colors.onTertiaryContainer],
  }[TONE[rule.group]] as [string, string];
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => openCollection(rule.id)}
      style={[styles.tile, { backgroundColor: background }]}
      testID={`collection-${rule.id}`}
    >
      <CollectionGlyph rule={rule} color={ink} />
      <View>
        <Text variant="titleSmall" style={{ color: ink }}>
          {localizedName(rule.names, language)}
        </Text>
        <Text variant="bodySmall" style={{ color: ink }}>
          {t('dishCount', { count })}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tile: {
    flexGrow: 1,
    flexBasis: '45%',
    minHeight: 112,
    borderRadius: radius.md,
    padding: spacing.md,
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
});
