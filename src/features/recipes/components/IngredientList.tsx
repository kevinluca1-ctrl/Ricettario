import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';

import type { RecipeIngredientRow } from '@/db/repositories/recipes';

import type { Language } from '@/i18n/languages';
import { spacing } from '@/theme';
import { Card } from '@/ui';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { scaleRecipe } from '@/features/scaling/scale';
import { ingredientLineParts } from '../format';
import { useRecipeFormat } from '../useRecipeFormat';

/** Density and liquid flag come from the linked ingredient when there is one. */
type Row = RecipeIngredientRow & { densityGPerMl?: number | null; isLiquid?: boolean | null };

type Props = {
  ingredients: Row[];
  baseServings: number;
  /** Servings to show amounts for; defaults to the recipe's own. */
  servings?: number;
  /** Language the recipe is read in, when it is not the app's. */
  language?: Language;
};

/** Read-only ingredient list, grouped under their group labels, scaled to the chosen servings. */
export function IngredientList({
  ingredients,
  baseServings,
  servings = baseServings,
  language: shown,
}: Props) {
  const theme = useTheme();
  const { language, unitLabel, words: t } = useRecipeFormat(shown);
  const { unitSystem } = usePreferences();

  type ScaledRow = (typeof scaledRows)[number];
  const scaledRows = scaleRecipe(ingredients, baseServings, servings, unitSystem);
  const groups: { label: string | null; rows: ScaledRow[] }[] = [];
  for (const row of scaledRows) {
    const last = groups.at(-1);
    if (last && last.label === row.groupLabel) last.rows.push(row);
    else groups.push({ label: row.groupLabel, rows: [row] });
  }

  return (
    <View style={styles.list}>
      {groups.map((group, index) => (
        <View key={`${group.label ?? ''}-${index}`} style={styles.group}>
          {group.label ? (
            <Text variant="titleSmall" style={[styles.label, { color: theme.colors.secondary }]}>
              {group.label}
            </Text>
          ) : null}
          <Card>
            {group.rows.map((row, position) => {
              const parts = ingredientLineParts(
                {
                  ...row,
                  quantity: row.scaled.quantity,
                  unit: row.scaled.unit,
                  equivalent: row.scaled.equivalent,
                },
                {
                  language,
                  unitLabel,
                  optionalLabel: t('detail.optional'),
                  alternativesLabel: (list) => t('detail.alternatives', { list }),
                },
              );
              const amount =
                parts.amount && row.scaled.approximate ? `≈ ${parts.amount}` : parts.amount;
              return (
                <View
                  key={row.id}
                  style={[
                    styles.row,
                    position > 0 && styles.divider,
                    { borderTopColor: theme.colors.outlineVariant },
                  ]}
                >
                  <Text variant="bodyLarge" style={styles.amount}>
                    {amount ?? ''}
                  </Text>
                  <Text variant="bodyLarge" style={styles.name}>
                    {parts.name}
                    {parts.notes.length > 0 ? (
                      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
                        {`, ${parts.notes.join(', ')}`}
                      </Text>
                    ) : null}
                  </Text>
                </View>
              );
            })}
          </Card>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md },
  group: { gap: spacing.sm },
  label: { paddingHorizontal: spacing.xs },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth },
  amount: { width: 84, fontWeight: '700' },
  name: { flex: 1 },
});
