import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Icon, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { DietDefinitionRow } from '@/db/repositories/nutrition';
import { localizedName } from '@/db/repositories/ingredients';
import type { DietStatus } from '@/db/schema/types';
import { formatNumber } from '@/features/recipes/format';
import { useLanguage } from '@/i18n/LanguageProvider';
import { radius, spacing } from '@/theme';
import {
  classifyDiets,
  recipeAllergens,
  type DietInput,
  type DietReason,
  type DietRule,
} from './classifyDiets';

type Rule = DietRule & { names: DietDefinitionRow['names'] };
type Props = { inputs: DietInput[]; rules: Rule[]; servings: number };

const STATUS_ICONS: Record<DietStatus, string> = {
  compliant: 'check-circle-outline',
  not_compliant: 'close-circle-outline',
  unknown: 'help-circle-outline',
};

/** Diet badges for the diets a recipe fits, allergens, and a "why" sheet. */
export function DietSummary({ inputs, rules, servings }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language } = useLanguage();
  const [open, setOpen] = useState(false);

  const results = useMemo(() => classifyDiets(rules, inputs, servings), [rules, inputs, servings]);
  const allergens = useMemo(() => recipeAllergens(inputs), [inputs]);
  const name = (id: string) => {
    const rule = rules.find((r) => r.id === id);
    return rule ? localizedName(rule.names, language) : id;
  };
  const fits = results.filter((r) => r.status === 'compliant');

  const reasonText = (reason: DietReason) => {
    switch (reason.kind) {
      case 'contains':
        return t('diets.reasons.contains', { ingredient: reason.ingredient });
      case 'unknownIngredients':
        return t('diets.reasons.unknownIngredients', {
          ingredients: reason.ingredients.join(', '),
        });
      case 'incompleteData':
        return t('diets.reasons.incompleteData');
      case 'metric':
        return t(`diets.reasons.${reason.metric}_${reason.bound}` as 'diets.reasons.carbsG_max', {
          value: formatNumber(Math.round(reason.value * 10) / 10, language),
          limit: formatNumber(reason.limit, language),
        });
    }
  };

  return (
    <View style={styles.wrap}>
      {/* One scrolling row: wrapped rows of pills were clipped on Android. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.pills}
      >
        {fits.length > 0 ? (
          fits.map((r) => (
            <View
              key={r.dietId}
              style={[styles.pill, { backgroundColor: theme.colors.secondaryContainer }]}
            >
              <Icon source="check" size={14} color={theme.colors.onSecondaryContainer} />
              <Text style={[styles.pillText, { color: theme.colors.onSecondaryContainer }]}>
                {name(r.dietId)}
              </Text>
            </View>
          ))
        ) : (
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('diets.none')}
          </Text>
        )}
      </ScrollView>
      <Text
        variant="bodySmall"
        style={{ color: theme.colors.onSurfaceVariant }}
        testID="allergen-line"
      >
        {allergens.allergens.length > 0
          ? `${t('diets.allergensTitle')}: ${allergens.allergens.map((a) => t(`diets.allergens.${a}`)).join(', ')}`
          : t('diets.allergensNone')}
        {allergens.unknown ? ` ${t('diets.allergensUnknown')}` : ''}
      </Text>
      <Button
        compact
        mode="text"
        icon="information-outline"
        style={styles.why}
        onPress={() => setOpen(true)}
        testID="diets-why"
      >
        {t('diets.why')}
      </Button>

      <Portal>
        <Dialog visible={open} onDismiss={() => setOpen(false)} style={styles.dialog}>
          <Dialog.Title>{t('diets.sheetTitle')}</Dialog.Title>
          <Dialog.ScrollArea style={styles.scrollArea}>
            <ScrollView contentContainerStyle={styles.sheet}>
              {results.map((r) => (
                <View key={r.dietId} style={styles.sheetRow}>
                  <Icon
                    source={STATUS_ICONS[r.status]}
                    size={20}
                    color={
                      r.status === 'compliant'
                        ? theme.colors.primary
                        : theme.colors.onSurfaceVariant
                    }
                  />
                  <View style={styles.sheetText}>
                    <Text variant="titleSmall">{`${name(r.dietId)}: ${t(`diets.status.${r.status}`)}`}</Text>
                    {r.reasons.map((reason, index) => (
                      <Text
                        key={index}
                        variant="bodySmall"
                        style={{ color: theme.colors.onSurfaceVariant }}
                      >
                        {reasonText(reason)}
                      </Text>
                    ))}
                  </View>
                </View>
              ))}
              <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
                {t('diets.note')}
              </Text>
            </ScrollView>
          </Dialog.ScrollArea>
          <Dialog.Actions>
            <Button onPress={() => setOpen(false)}>{t('diets.close')}</Button>
          </Dialog.Actions>
        </Dialog>
      </Portal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.xs },
  pills: { flexDirection: 'row', gap: 6, paddingVertical: 2 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.lg,
  },
  pillText: { fontSize: 13, lineHeight: 18, letterSpacing: 0, fontWeight: '500' },
  why: { alignSelf: 'flex-start' },
  dialog: { maxHeight: '85%' },
  scrollArea: { paddingHorizontal: 0 },
  sheet: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.md },
  sheetRow: { flexDirection: 'row', gap: spacing.sm },
  sheetText: { flex: 1, gap: 2 },
});
