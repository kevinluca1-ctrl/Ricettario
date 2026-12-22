import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { HelperText, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { isoDateIn } from '@/features/pantry/stock';
import { useLanguage } from '@/i18n/LanguageProvider';
import { longDay, parseDay, shortDay } from '@/lib/days';
import { spacing } from '@/theme';
import { Chip } from '@/ui';

/** Days offered as "keeps for about". */
const KEEPS = [3, 7, 30, 180] as const;

/** yyyy-mm-dd, null without a date, undefined while the text is not a day. */
export type DayValue = string | null | undefined;

type Props = { value: DayValue; onChange: (day: DayValue) => void; testID: string };

/** Best before: typed the way it stands on the pack, or picked as "keeps for about". */
export function DateField({ value, onChange, testID }: Props) {
  const { t } = useTranslation('pantry');
  const { language } = useLanguage();
  const [text, setText] = useState(value ? shortDay(value, language) : '');
  const [today] = useState(() => new Date());
  const pick = (day: string | null) => {
    setText(day ? shortDay(day, language) : '');
    onChange(day);
  };
  return (
    <View style={styles.field}>
      <StableTextInput
        label={t('dialog.expires')}
        placeholder={t('dialog.expiresFormat')}
        value={text}
        error={value === undefined}
        keyboardType="numeric"
        testID={testID}
        onChangeText={(next) => {
          setText(next);
          onChange(parseDay(next, today));
        }}
      />
      {value === undefined ? (
        <HelperText type="error" testID={`${testID}-error`}>
          {t('dialog.invalidDate')}
        </HelperText>
      ) : value && text !== shortDay(value, language) ? (
        <HelperText type="info" testID={`${testID}-day`}>
          {longDay(value, language)}
        </HelperText>
      ) : null}
      <Text variant="labelLarge">{t('scan.keeps')}</Text>
      <View style={styles.chips}>
        {KEEPS.map((days) => {
          const day = isoDateIn(days, today);
          return (
            <Chip
              key={days}
              selected={value === day}
              onPress={() => pick(value === day ? null : day)}
              testID={`${testID}-keeps-${days}`}
            >
              {t('scan.keepsDays', { count: days })}
            </Chip>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
