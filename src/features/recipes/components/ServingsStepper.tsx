import { StyleSheet, View } from 'react-native';
import { Button, IconButton, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { formatNumber } from '../format';
import { ServingSize } from './ServingSize';

type Props = {
  base: number;
  value: number;
  /** How much one serving is, when the recipe says so. */
  size?: string | null;
  onChange: (servings: number) => void;
};

/** Choose how many servings to cook; amounts scale live. Steps of one, never below one. */
export function ServingsStepper({ base, value, size, onChange }: Props) {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const min = Math.min(1, base);
  const changed = value !== base;

  return (
    <View>
      <View style={styles.row}>
        <IconButton
          icon="minus"
          mode="contained-tonal"
          size={20}
          disabled={value - 1 < min}
          onPress={() => onChange(Math.max(min, value - 1))}
          accessibilityLabel={t('scaling.fewer')}
          testID="servings-minus"
        />
        <Text variant="titleMedium" testID="servings-value">
          {t('detail.servings', { count: value, value: formatNumber(value, language) })}
        </Text>
        <IconButton
          icon="plus"
          mode="contained-tonal"
          size={20}
          disabled={value >= 99}
          onPress={() => onChange(value + 1)}
          accessibilityLabel={t('scaling.more')}
          testID="servings-plus"
        />
        {changed ? (
          <Button compact onPress={() => onChange(base)} testID="servings-reset">
            {t('scaling.reset', { value: formatNumber(base, language) })}
          </Button>
        ) : null}
      </View>
      <ServingSize size={size} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: spacing.xs },
});
