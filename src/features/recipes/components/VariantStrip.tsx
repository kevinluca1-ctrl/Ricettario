import { useRef, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { VariantGroupMember } from '@/db/repositories/variants';
import { radius, spacing } from '@/theme';
import { useVariantLabel } from '../useVariantLabel';
import { VariantThumb } from './VariantThumb';

type Props = {
  /** The original and all its variants (getVariantGroup). */
  members: readonly VariantGroupMember[];
  currentId: string;
  /** What is different here, in the language the recipe is read in. */
  summary: string | null;
  onSelect: (id: string) => void;
  onCreate: () => void;
};

/**
 * The original and its variants side by side, right under the title: the open one is filled,
 * a tap switches to another. Nothing shows for a recipe without variants.
 */
export function VariantStrip({ members, currentId, summary, onSelect, onCreate }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const kindOf = useVariantLabel();
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  if (members.length < 2) return null;
  const muted = theme.colors.onSurfaceVariant;

  return (
    <View style={styles.wrap} testID="variant-strip">
      <Text variant="labelLarge" style={{ color: muted }}>
        {t('variant.group')}
      </Text>
      <ScrollView
        ref={scroll}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.bleed}
        contentContainerStyle={styles.row}
      >
        {members.map((member) => {
          const current = member.id === currentId;
          const color = current ? theme.colors.onPrimaryContainer : theme.colors.onSurface;
          return (
            <Pressable
              key={member.id}
              onPress={() => {
                if (!current) onSelect(member.id);
              }}
              // The open one may be far to the right: bring it into view.
              onLayout={(event) => {
                if (current) {
                  scroll.current?.scrollTo({
                    x: Math.max(0, event.nativeEvent.layout.x - spacing.xl),
                    animated: false,
                  });
                }
              }}
              android_ripple={{ color: theme.colors.outlineVariant, foreground: true }}
              accessibilityRole="radio"
              accessibilityState={{ checked: current }}
              accessibilityLabel={`${member.title}, ${kindOf(member)}`}
              style={[
                styles.card,
                current
                  ? {
                      backgroundColor: theme.colors.primaryContainer,
                      borderColor: theme.colors.primary,
                    }
                  : { borderColor: theme.colors.outlineVariant },
              ]}
              testID={`variant-${member.id}`}
            >
              <VariantThumb cover={member.cover} />
              <View style={styles.text}>
                <Text variant="titleSmall" numberOfLines={2} style={{ color }}>
                  {member.title}
                </Text>
                <Text
                  variant="labelSmall"
                  numberOfLines={1}
                  style={{ color: current ? color : muted }}
                >
                  {kindOf(member)}
                </Text>
              </View>
            </Pressable>
          );
        })}
        <Pressable
          onPress={onCreate}
          android_ripple={{ color: theme.colors.outlineVariant, foreground: true }}
          accessibilityRole="button"
          accessibilityLabel={t('variant.create')}
          style={[styles.add, { borderColor: theme.colors.outline }]}
          testID="variant-add"
        >
          <Icon source="plus" size={24} color={muted} />
        </Pressable>
      </ScrollView>
      {summary ? (
        <Text variant="bodyMedium" style={{ color: muted }} testID="variant-difference">
          {t('variant.difference', { text: summary })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  // The row runs to both edges of the screen, past the padding of the header.
  bleed: { marginHorizontal: -spacing.md },
  row: { paddingHorizontal: spacing.md, gap: spacing.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    width: 212,
    minHeight: 72,
    padding: spacing.sm,
    borderWidth: 1,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  text: { flex: 1, gap: 2 },
  add: {
    width: 56,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: radius.md,
    overflow: 'hidden',
  },
});
