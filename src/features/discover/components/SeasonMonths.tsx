import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useLanguage } from '@/i18n/LanguageProvider';
import { countryName } from '@/lib/countries';
import { radius, spacing } from '@/theme';
import { Card } from '@/ui';

import { seasonOf } from '../season';
import { useSeasonCountry } from '../useSeasonCountry';

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

/** The twelve months of a food in the chosen country; nothing when the calendar lacks it. */
export function SeasonMonths({ foodId }: { foodId: string }) {
  const { t } = useTranslation('discover');
  const { language } = useLanguage();
  const { colors } = useTheme();
  const { country } = useSeasonCountry();
  const season = seasonOf(country, foodId);
  if (season.length === 0) return null;
  const format = (style: 'narrow' | 'long') => {
    const formatter = new Intl.DateTimeFormat(language, { month: style });
    return (month: number) => formatter.format(new Date(2026, month - 1, 1));
  };
  const letter = format('narrow');
  const name = format('long');
  const title = t('season.months', { country: countryName(country.toUpperCase(), language) });
  return (
    <Card>
      <View
        style={styles.box}
        accessible
        accessibilityLabel={`${title}: ${season.map(name).join(', ')}`}
        testID="season-months"
      >
        <Text variant="titleSmall">{title}</Text>
        <View style={styles.row}>
          {MONTHS.map((month) => {
            const on = season.includes(month);
            return (
              <View
                key={month}
                style={[styles.month, on && { backgroundColor: colors.secondaryContainer }]}
              >
                <Text
                  variant="labelMedium"
                  style={{ color: on ? colors.onSecondaryContainer : colors.onSurfaceVariant }}
                >
                  {letter(month)}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  box: { padding: spacing.md, gap: spacing.sm },
  row: { flexDirection: 'row', gap: 2 },
  month: { flex: 1, alignItems: 'center', paddingVertical: 6, borderRadius: radius.sm },
});
