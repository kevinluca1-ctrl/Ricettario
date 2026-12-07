import { StyleSheet, View } from 'react-native';
import { Button, List, Surface, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useCatalogQuery, useDbQuery } from '@/db/DatabaseProvider';
import { listPlaces } from '@/db/repositories/atlas';
import { listArchiveDishes, listDishes } from '@/db/repositories/dishes';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';
import { radius, spacing } from '@/theme';

import {
  archiveCandidates,
  archiveSuggestion,
  dishCandidates,
  dishSuggestion,
  type SuggestibleValues,
} from '../candidates';
import { matchDishes, normalizeName, type CandidateSource } from '../match';
import { useWikidataLookup } from '../online/useWikidataLookup';
import { wikidataCandidates, wikidataSuggestion } from '../online/wikidata';

const ICONS: Record<CandidateSource, string> = {
  archive: 'history',
  dictionary: 'book-open-variant',
  wikidata: 'web',
};

/** A local match this good makes an online lookup unnecessary (starts with the typed text). */
const GOOD_FIT = 80;
const MIN_LETTERS = 3;
const ONLINE_LIMIT = 3;

type Props = {
  title: string;
  /** `wikidataId`: the dish's Wikidata item, from Wikidata or from an own recipe. */
  onPick: (
    title: string,
    values: Partial<SuggestibleValues>,
    source: CandidateSource,
    wikidataId?: string,
  ) => void;
};

/**
 * Known dishes for the typed title: own recipes, then the dish dictionary (F52), then
 * Wikidata when neither fits well and online suggestions are on (D12). Before the
 * first online lookup a notice asks; nothing is sent until it is answered.
 */
export function TitleSuggestions({ title, onPick }: Props) {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const { onlineSuggestions, onlineNoticeSeen, setPreference } = usePreferences();
  const dishes = useCatalogQuery('dishes', listDishes);
  const places = useCatalogQuery('places', listPlaces);
  const archive = useDbQuery(listArchiveDishes);

  const local = matchDishes(title, [
    ...archiveCandidates(archive),
    ...dishCandidates(dishes, language),
  ]).filter((match) => match.label !== title.trim());

  const wantsOnline =
    onlineSuggestions &&
    normalizeName(title).length >= MIN_LETTERS &&
    !local.some((match) => match.score >= GOOD_FIT);
  const found = useWikidataLookup(title, wantsOnline && onlineNoticeSeen);
  const localNames = new Set(local.map((match) => normalizeName(match.label)));
  const online = wantsOnline
    ? matchDishes(title, wikidataCandidates(found, language))
        .filter((match) => !localNames.has(normalizeName(match.label)))
        .filter((match) => match.label !== title.trim())
        .slice(0, ONLINE_LIMIT)
    : [];
  const showNotice = wantsOnline && !onlineNoticeSeen;

  const matches = [...local, ...online];
  if (matches.length === 0 && !showNotice) return null;

  const pick = (id: string, source: CandidateSource) => {
    if (source === 'archive') {
      const recipe = archive.find((row) => row.id === id);
      // Carries the dish's Wikidata item along, e.g. for photo suggestions.
      if (recipe) {
        onPick(recipe.title, archiveSuggestion(recipe), 'archive', recipe.wikidataId ?? undefined);
      }
      return;
    }
    if (source === 'wikidata') {
      const dish = found.find((row) => row.id === id);
      if (!dish) return;
      const values = wikidataSuggestion(dish, language, places);
      onPick(values.title ?? title, values, 'wikidata', dish.id);
      return;
    }
    const dish = dishes.find((row) => row.id === id);
    if (!dish) return;
    const values = dishSuggestion(dish, language);
    onPick(values.title ?? title, values, 'dictionary', dish.wikidataId ?? undefined);
  };

  const description = (source: CandidateSource) => {
    if (source === 'archive') return t('suggestions.fromArchive');
    if (source === 'wikidata') return t('suggestions.fromWikidata');
    return undefined;
  };

  const answerNotice = (allow: boolean) => {
    setPreference('onlineNoticeSeen', true);
    if (!allow) setPreference('onlineSuggestions', false);
  };

  return (
    <Surface elevation={1} style={styles.list} testID="title-suggestions">
      {matches.length > 0 ? (
        <Text variant="labelMedium" style={styles.heading}>
          {t('suggestions.known')}
        </Text>
      ) : null}
      {matches.map((match) => (
        <List.Item
          key={`${match.source}-${match.id}`}
          title={match.label}
          description={description(match.source)}
          left={(props) => <List.Icon {...props} icon={ICONS[match.source]} />}
          onPress={() => pick(match.id, match.source)}
          testID={`title-suggestion-${match.id}`}
        />
      ))}
      {showNotice ? (
        <View style={styles.notice} testID="online-notice">
          <Text variant="titleSmall">{t('suggestions.online.title')}</Text>
          <Text variant="bodySmall">{t('suggestions.online.body')}</Text>
          <View style={styles.actions}>
            <Button onPress={() => answerNotice(false)} testID="online-notice-not-now">
              {t('suggestions.online.notNow')}
            </Button>
            <Button
              mode="contained-tonal"
              onPress={() => answerNotice(true)}
              testID="online-notice-allow"
            >
              {t('suggestions.online.allow')}
            </Button>
          </View>
        </View>
      ) : null}
    </Surface>
  );
}

const styles = StyleSheet.create({
  list: { borderRadius: radius.md, paddingVertical: spacing.xs },
  heading: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  notice: { paddingHorizontal: spacing.md, paddingVertical: spacing.sm, gap: spacing.xs },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.sm },
});
