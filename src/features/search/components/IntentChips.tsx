// What the search understood from the typed text, as chips that can be removed.
import { ScrollView, StyleSheet } from 'react-native';

import { useTranslation } from 'react-i18next';

import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { spacing } from '@/theme';
import { Chip } from '@/ui';

import { intentKey, type QueryIntent } from '../understandQuery';

type Props = { intents: readonly QueryIntent[]; onRemove: (intent: QueryIntent) => void };

export function IntentChips({ intents, onRemove }: Props) {
  const { t } = useTranslation('recipes');
  const { formatMinutes } = useRecipeFormat();
  if (intents.length === 0) return null;
  const labelOf = (intent: QueryIntent) => {
    switch (intent.kind) {
      case 'time':
        return t('search.intent.time', { time: formatMinutes(intent.maxMinutes) });
      case 'favorite':
        return t('search.intent.favorite');
      case 'photo':
        return t('search.intent.photo');
      default:
        return intent.label;
    }
  };
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.row}
      testID="intent-chips"
    >
      {intents.map((intent) => (
        <Chip
          key={intentKey(intent)}
          selected
          icon="auto-fix"
          onClose={() => onRemove(intent)}
          closeIconAccessibilityLabel={t('search.intent.remove', { label: labelOf(intent) })}
          testID={`intent-${intentKey(intent)}`}
        >
          {labelOf(intent)}
        </Chip>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ row: { gap: spacing.sm, paddingHorizontal: spacing.md } });
