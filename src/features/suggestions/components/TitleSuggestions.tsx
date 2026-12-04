import { StyleSheet } from 'react-native';
import { List, Surface, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDbQuery } from '@/db/DatabaseProvider';
import { listArchiveDishes, listDishes } from '@/db/repositories/dishes';
import { useLanguage } from '@/i18n/LanguageProvider';
import { radius, spacing } from '@/theme';

import {
  archiveCandidates,
  archiveSuggestion,
  dishCandidates,
  dishSuggestion,
  type SuggestibleValues,
} from '../candidates';
import { matchDishes } from '../match';
import type { SuggestionSource } from '../merge';

const ARCHIVE_ICON = 'history';
const DICTIONARY_ICON = 'book-open-variant';

type Props = {
  title: string;
  onPick: (
    title: string,
    values: Partial<SuggestibleValues>,
    source: Extract<SuggestionSource, 'archive' | 'dictionary'>,
  ) => void;
};

/** Known dishes for the typed title: own recipes first, then the dish dictionary (F52). */
export function TitleSuggestions({ title, onPick }: Props) {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const dishes = useCatalogQuery('dishes', listDishes);
  const archive = useDbQuery(listArchiveDishes);

  const matches = matchDishes(title, [
    ...archiveCandidates(archive),
    ...dishCandidates(dishes, language),
  ]).filter((match) => match.label !== title.trim());
  if (matches.length === 0) return null;

  const pick = (id: string, source: 'archive' | 'dictionary') => {
    if (source === 'archive') {
      const recipe = archive.find((row) => row.id === id);
      if (recipe) onPick(recipe.title, archiveSuggestion(recipe), 'archive');
      return;
    }
    const dish = dishes.find((row) => row.id === id);
    if (!dish) return;
    const values = dishSuggestion(dish, language);
    onPick(values.title ?? title, values, 'dictionary');
  };

  return (
    <Surface elevation={1} style={styles.list} testID="title-suggestions">
      <Text variant="labelMedium" style={styles.heading}>
        {t('suggestions.known')}
      </Text>
      {matches.map((match) => (
        <List.Item
          key={`${match.source}-${match.id}`}
          title={match.label}
          description={match.source === 'archive' ? t('suggestions.fromArchive') : undefined}
          left={(props) => (
            <List.Icon
              {...props}
              icon={match.source === 'archive' ? ARCHIVE_ICON : DICTIONARY_ICON}
            />
          )}
          onPress={() => pick(match.id, match.source)}
          testID={`title-suggestion-${match.id}`}
        />
      ))}
    </Surface>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: radius.md, paddingVertical: spacing.xs },
  heading: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
});
