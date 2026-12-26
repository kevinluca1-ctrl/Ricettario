import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { Nutrients } from '@/db/schema/types';
import { ServingSize } from '@/features/recipes/components/ServingSize';
import { formatNumber } from '@/features/recipes/format';
import { useLanguage } from '@/i18n/LanguageProvider';
import { radius, spacing } from '@/theme';
import { Segmented } from '@/ui';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { computeNutrition, type NutritionInput } from './computeNutrition';
import { wwSmartPoints } from './wwPoints';

type Props = {
  inputs: NutritionInput[];
  baseServings: number;
  servings: number;
  servingSize?: string | null;
};

/** Card values (decision D11) and the ones one tap deeper. */
const MAIN = ['kcal', 'proteinG', 'carbsG', 'fatG'] as const;
const MORE = ['sugarG', 'fiberG', 'satFatG', 'saltG'] as const;
type Key = (typeof MAIN)[number] | (typeof MORE)[number];

/** Whole grams above 10, one decimal below; kcal always whole. */
function rounded(key: Key, value: number): number {
  if (key === 'kcal') return Math.round(value);
  return value >= 10 ? Math.round(value) : Math.round(value * 10) / 10;
}

export function NutritionPanel({ inputs, baseServings, servings, servingSize }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language } = useLanguage();
  const [scope, setScope] = useState<'portion' | 'recipe'>('portion');
  const [expanded, setExpanded] = useState(false);
  const { showWwPoints } = usePreferences();

  const result = computeNutrition(inputs, baseServings);
  if (result.withData === 0) {
    return (
      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('nutrition.empty')}
      </Text>
    );
  }

  // Per portion does not change with servings; the whole recipe follows the chosen servings.
  const values: Nutrients =
    scope === 'portion'
      ? result.perPortion
      : (Object.fromEntries(
          Object.entries(result.perPortion).map(([key, value]) => [key, value * servings]),
        ) as Nutrients);
  const show = (key: Key) =>
    key === 'kcal'
      ? formatNumber(rounded(key, values[key]), language)
      : `${formatNumber(rounded(key, values[key]), language)} g`;

  return (
    <View style={styles.panel}>
      <Segmented
        value={scope}
        onChange={setScope}
        options={[
          { value: 'portion', label: t('nutrition.perPortion') },
          // Short label: the button is narrow. The servings show in the stepper above.
          { value: 'recipe', label: t('nutrition.wholeRecipe') },
        ]}
      />
      {scope === 'portion' ? <ServingSize size={servingSize} /> : null}
      <Surface
        mode="flat"
        elevation={0}
        style={[styles.row, { backgroundColor: theme.colors.surfaceVariant }]}
      >
        {MAIN.map((key) => (
          <View key={key} style={styles.cell}>
            <Text variant="titleMedium" testID={`nutrition-${key}`}>
              {show(key)}
            </Text>
            <Text variant="labelSmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {t(`nutrition.${key}`)}
            </Text>
          </View>
        ))}
      </Surface>

      {showWwPoints ? (
        <View style={styles.points} testID="ww-points">
          <Icon source="scale-bathroom" size={18} color={theme.colors.primary} />
          <Text variant="titleSmall">
            {t('nutrition.wwPoints', {
              count: wwSmartPoints(values),
              scope:
                scope === 'portion'
                  ? t('nutrition.perPortion')
                  : t('nutrition.perRecipe', { count: servings }),
            })}
          </Text>
        </View>
      ) : null}

      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((value) => !value)}
        style={styles.toggle}
        testID="nutrition-more"
      >
        <Icon
          source={expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={theme.colors.primary}
        />
        <Text variant="labelLarge" style={{ color: theme.colors.primary }}>
          {expanded ? t('nutrition.less') : t('nutrition.more')}
        </Text>
      </Pressable>

      {expanded ? (
        <View style={styles.details}>
          {MORE.map((key) => (
            <View key={key} style={styles.detailRow}>
              <Text variant="bodyMedium">{t(`nutrition.${key}`)}</Text>
              <Text variant="bodyMedium">{show(key)}</Text>
            </View>
          ))}
          {result.missing.length > 0 ? (
            <View style={styles.missing}>
              <Text variant="labelLarge">{t('nutrition.missingTitle')}</Text>
              {result.missing.map((item, index) => (
                <Text
                  key={`${item.rawText}-${index}`}
                  variant="bodySmall"
                  style={{ color: theme.colors.onSurfaceVariant }}
                >
                  {`${item.rawText}: ${t(`nutrition.reasons.${item.reason}`)}`}
                </Text>
              ))}
            </View>
          ) : null}
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('nutrition.note')}
          </Text>
          {showWwPoints ? (
            <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
              {t('nutrition.wwPointsNote')}
            </Text>
          ) : null}
        </View>
      ) : null}

      {result.completeness < 1 ? (
        <Text
          variant="bodySmall"
          style={{ color: theme.colors.onSurfaceVariant }}
          testID="nutrition-completeness"
        >
          {t('nutrition.completeness', { withData: result.withData, counted: result.counted })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: spacing.sm },
  row: { flexDirection: 'row', borderRadius: radius.md, paddingVertical: spacing.sm },
  cell: { flex: 1, alignItems: 'center', gap: 2 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: 'flex-start' },
  details: { gap: spacing.xs },
  detailRow: { flexDirection: 'row', justifyContent: 'space-between' },
  missing: { gap: 2, marginTop: spacing.xs },
  points: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
