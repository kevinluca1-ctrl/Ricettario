import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { foodIcon } from '@/features/pantry/foodIcons';
import { PickDialog } from '@/features/profile/PickDialog';
import { useLanguage } from '@/i18n/LanguageProvider';
import { countryName } from '@/lib/countries';
import { spacing } from '@/theme';
import { Chip, Section } from '@/ui';

import {
  inSeason,
  isSeasonCountry,
  SEASON_COUNTRIES,
  SEASON_INCLUDES,
  type SeasonCountry,
} from '../season';
import { useSeasonCountry } from '../useSeasonCountry';

type Props = {
  month: number;
  foodName: (id: string) => string;
  foodById: ReadonlyMap<string, { category: string | null }>;
};

/** What is harvested now, by default where the user lives. */
export function SeasonSection({ month, foodName, foodById }: Props) {
  const { t } = useTranslation('discover');
  const { language } = useLanguage();
  const theme = useTheme();
  const { country, quick, missing, choose } = useSeasonCountry();
  const [picking, setPicking] = useState(false);
  const nameOf = (code: string) => countryName(code.toUpperCase(), language);
  const muted = { color: theme.colors.onSurfaceVariant };
  const includes = SEASON_INCLUDES[country];
  const options = SEASON_COUNTRIES.map((code: SeasonCountry) => ({
    id: code,
    label: nameOf(code),
  })).sort((a, b) => a.label.localeCompare(b.label, language));

  return (
    <Section title={t('season.title')} testID="discover-season">
      <View style={styles.chips}>
        {quick.map((code) => (
          <Chip
            key={code}
            selected={code === country}
            onPress={() => choose(code)}
            testID={`season-${code}`}
          >
            {nameOf(code)}
          </Chip>
        ))}
        <Chip opensMenu onPress={() => setPicking(true)} testID="season-more">
          {t('season.more')}
        </Chip>
      </View>
      {missing ? (
        <Text variant="bodySmall" style={muted} testID="season-missing">
          {t('season.missing', { country: nameOf(missing), shown: nameOf(country) })}
        </Text>
      ) : null}
      <View style={styles.chips}>
        {inSeason(country, month).map((food) => (
          <Chip
            key={food.ingredientId}
            icon={foodIcon(foodById.get(food.ingredientId)?.category)}
            onPress={() =>
              router.push({
                pathname: '/discover/[kind]/[id]',
                params: { kind: 'food', id: food.ingredientId },
              })
            }
            testID={`season-${food.ingredientId}`}
          >
            {food.isLast
              ? t('season.last', { name: foodName(food.ingredientId) })
              : foodName(food.ingredientId)}
          </Chip>
        ))}
      </View>
      <Text variant="bodySmall" style={muted}>
        {t(includes ? `season.includes.${includes}` : 'season.note')}
      </Text>
      {picking ? (
        <PickDialog
          title={t('season.choose')}
          options={options}
          value={country}
          onPick={(code) => {
            if (code && isSeasonCountry(code)) choose(code);
          }}
          onDismiss={() => setPicking(false)}
        />
      ) : null}
    </Section>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
