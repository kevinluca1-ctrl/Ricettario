import { StyleSheet, View } from 'react-native';
import { Button, HelperText, List, Surface, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useState } from 'react';

import { useCatalogQuery, useDbQuery } from '@/db/DatabaseProvider';
import { listPlaces, listThemes } from '@/db/repositories/atlas';
import { listArchiveDishes, listDishes } from '@/db/repositories/dishes';
import { useAccount } from '@/features/account/useAccount';
import { suggestDishWithAi, type AiError } from '@/features/import/ai/aiClient';
import { listTerms } from '@/db/repositories/terms';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';
import { radius, spacing } from '@/theme';

import { aiDishSuggestion } from '../aiDish';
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
    source: CandidateSource | 'ai',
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
  const terms = useCatalogQuery('terms', listTerms);
  const themes = useCatalogQuery('themes', listThemes);
  const { email } = useAccount();
  const [ai, setAi] = useState<{ busy: boolean; error: AiError | null }>({
    busy: false,
    error: null,
  });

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
  // The AI is asked only by a tap, for a dish nothing else knows, and only the name is sent.
  const canAskAi =
    email !== null &&
    normalizeName(title).length >= MIN_LETTERS &&
    !matches.some((match) => match.score >= GOOD_FIT);
  if (matches.length === 0 && !showNotice && !canAskAi) return null;

  const askAi = async () => {
    if (ai.busy) return;
    setAi({ busy: true, error: null });
    const result = await suggestDishWithAi({ name: title, uiLanguage: language });
    if (!result.ok) {
      setAi({ busy: false, error: result.error });
      return;
    }
    setAi({ busy: false, error: null });
    const values = aiDishSuggestion(result.dish, title, { terms, places, themes }, language);
    onPick(values.title ?? title, values, 'ai');
  };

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
      {canAskAi ? (
        <>
          <List.Item
            title={t('suggestions.ai.ask', { title: title.trim() })}
            description={ai.busy ? t('suggestions.ai.asking') : t('suggestions.ai.hint')}
            left={(props) => <List.Icon {...props} icon="creation-outline" />}
            onPress={() => void askAi()}
            disabled={ai.busy}
            testID="title-suggestion-ai"
          />
          {ai.error ? (
            <HelperText type="error" testID="title-suggestion-ai-error">
              {t(`import.errors.${ai.error}`)}
            </HelperText>
          ) : null}
        </>
      ) : null}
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
