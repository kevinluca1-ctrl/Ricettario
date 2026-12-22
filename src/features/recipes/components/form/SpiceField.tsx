import { Pressable, StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { SPICE_LEVELS, type SpiceLevel } from '@/db/schema/types';
import { radius, spacing } from '@/theme';

type Props = {
  value: SpiceLevel | null;
  onChange: (value: SpiceLevel | null) => void;
};

/**
 * How hot a dish is, as one to five chillies. Empty says nothing about it. The words below name
 * the chosen level with an example, so that a 3 means the same in every recipe.
 */
export function SpiceField({ value, onChange }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  return (
    <View style={styles.field}>
      <Text variant="labelLarge">{t('form.fields.spiceLevel')}</Text>
      <View style={styles.row} accessibilityRole="radiogroup">
        {SPICE_LEVELS.map((level) => {
          const lit = value !== null && level <= value;
          return (
            <Pressable
              key={level}
              onPress={() => onChange(value === level ? null : level)}
              android_ripple={{ color: theme.colors.outlineVariant }}
              accessibilityRole="radio"
              accessibilityState={{ checked: value === level }}
              accessibilityLabel={t('spice.spoken', { level, name: t(`spice.names.${level}`) })}
              style={styles.chilli}
              testID={`spice-${level}`}
            >
              <Icon
                source={lit ? 'chili-mild' : 'chili-mild-outline'}
                size={28}
                color={lit ? theme.colors.primary : theme.colors.onSurfaceVariant}
              />
            </Pressable>
          );
        })}
        {value !== null ? (
          <Button compact onPress={() => onChange(null)} testID="spice-clear">
            {t('spice.clear')}
          </Button>
        ) : null}
      </View>
      <Text
        variant="bodySmall"
        style={{ color: theme.colors.onSurfaceVariant }}
        accessibilityLiveRegion="polite"
        testID="spice-meaning"
      >
        {value === null
          ? t('spice.none')
          : t('spice.meaning', {
              name: t(`spice.names.${value}`),
              example: t(`spice.examples.${value}`),
            })}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', marginLeft: -spacing.sm },
  chilli: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.full,
    overflow: 'hidden',
  },
});
