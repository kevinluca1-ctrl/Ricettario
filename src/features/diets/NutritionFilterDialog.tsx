import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { numberToInput, parseOptionalNumber } from '@/features/recipes/format';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import type { FactFilter, MacroFilterKey } from './recipeFacts';

/** Which bound each field sets: limits people usually look for. */
const FIELDS: { key: MacroFilterKey; bound: 'min' | 'max' }[] = [
  { key: 'kcal', bound: 'max' },
  { key: 'proteinG', bound: 'min' },
  { key: 'carbsG', bound: 'max' },
  { key: 'fatG', bound: 'max' },
  { key: 'sugarG', bound: 'max' },
];

type Props = {
  ranges: FactFilter['ranges'];
  onApply: (ranges: FactFilter['ranges']) => void;
  onDismiss: () => void;
};

export function NutritionFilterDialog({ ranges, onApply, onDismiss }: Props) {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const [text, setText] = useState<Record<MacroFilterKey, string>>(
    () =>
      Object.fromEntries(
        FIELDS.map(({ key, bound }) => [
          key,
          numberToInput(ranges[key]?.[bound] ?? null, language),
        ]),
      ) as Record<MacroFilterKey, string>,
  );

  const parsed = FIELDS.map(({ key, bound }) => ({
    key,
    bound,
    result: parseOptionalNumber(text[key]),
  }));
  const invalid = parsed.some(
    ({ result }) => !result.ok || (result.value !== null && result.value < 0),
  );

  const apply = () => {
    const next: FactFilter['ranges'] = {};
    for (const { key, bound, result } of parsed) {
      if (result.ok && result.value !== null) next[key] = { [bound]: result.value };
    }
    onApply(next);
  };

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss}>
        <Dialog.Title>{t('list.nutritionFilter.title')}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text variant="bodySmall">{t('list.nutritionFilter.hint')}</Text>
            {FIELDS.map(({ key, bound }) => (
              <View key={key}>
                <StableTextInput
                  mode="outlined"
                  dense
                  keyboardType="decimal-pad"
                  label={t(
                    `list.nutritionFilter.${key}_${bound}` as 'list.nutritionFilter.kcal_max',
                  )}
                  value={text[key]}
                  onChangeText={(value) => setText((current) => ({ ...current, [key]: value }))}
                  testID={`range-${key}`}
                />
              </View>
            ))}
            {invalid ? <HelperText type="error">{t('validation.invalidNumber')}</HelperText> : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={() => onApply({})}>{t('list.nutritionFilter.clear')}</Button>
          <Button onPress={apply} disabled={invalid} testID="range-apply">
            {t('list.nutritionFilter.apply')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  scrollArea: { paddingHorizontal: 0 },
  content: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: spacing.sm },
});
