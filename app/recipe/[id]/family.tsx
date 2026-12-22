import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Divider, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { MissingPage } from '@/components/MissingPage';
import { SignInHint } from '@/features/import/components/SignInHint';
import { useDb, useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import {
  getRecipeFamily,
  listFamilies,
  listFamilyRecipes,
  saveRecipeFamily,
} from '@/db/repositories/families';
import { listPlaces } from '@/db/repositories/atlas';
import { getRecipe, titlesOf } from '@/db/repositories/recipes';
import { useAccount } from '@/features/account/useAccount';
import { suggestFamilyWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { FamilySuggestion } from '@/features/import/ai/family';
import { matchPlace } from '@/features/import/mapDraft';
import { useTitleChoice } from '@/features/titles/useTitles';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Card, Chip } from '@/ui';

/**
 * Dish family (docs/PLAN.md 6.9): see the family of this recipe, ask the AI for one, or
 * join a family the archive already has. The AI's answer is a draft shown for review;
 * nothing is saved before the user taps Save.
 */
export default function FamilyScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const db = useDb();
  const mutate = useDbMutation();
  const { language } = useLanguage();
  const { email } = useAccount();
  const detail = useDbQuery(useCallback((d) => getRecipe(d, id), [id]));
  const family = useDbQuery(useCallback((d) => getRecipeFamily(d, id), [id]));
  const families = useDbQuery(useCallback((d) => listFamilies(d), []));
  const familyId = family?.id;
  const relatives = useDbQuery(
    useCallback(
      (d) => (familyId ? listFamilyRecipes(d, familyId).filter((row) => row.id !== id) : []),
      [familyId, id],
    ),
  );
  const choice = useTitleChoice();
  const titles = useDbQuery(
    useCallback(
      (d) =>
        titlesOf(
          d,
          relatives.map((row) => row.id),
          choice,
        ),
      [relatives, choice],
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [draft, setDraft] = useState<FamilySuggestion | null>(null);
  if (!detail) return <MissingPage kind="recipe" />;
  const muted = { color: theme.colors.onSurfaceVariant };

  const ask = async () => {
    setBusy(true);
    setError(null);
    const result = await suggestFamilyWithAi({
      title: detail.recipe.title,
      localDishName: detail.recipe.dishLocalName,
      cuisine: detail.recipe.cuisine,
      ingredients: detail.ingredients.map((row) => row.rawText).slice(0, 40),
      knownFamilies: families.map((item) => item.label),
      uiLanguage: language,
    });
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setDraft(result.data);
  };

  const saveDraft = () => {
    if (!draft) return;
    const places = listPlaces(db);
    mutate((tx) =>
      saveRecipeFamily(tx, id, {
        familyId: null,
        label: draft.familyLabel,
        description: draft.description,
        language,
        originStatus: draft.originStatus,
        originNote: draft.originNote,
        members: draft.members.map((member) => ({
          localName: member.localName,
          language: member.language ?? null,
          placeId: member.placeName
            ? matchPlace(places, member.placeName, member.countryCode ?? null)
            : null,
          keyDifferences: member.keyDifferences,
        })),
        claims: draft.claims.flatMap((claim) => {
          const placeId = matchPlace(places, claim.placeName, claim.countryCode ?? null);
          return placeId ? [{ placeId, note: claim.note }] : [];
        }),
      }),
    );
    setDraft(null);
  };

  const join = (familyId: string, label: string) => {
    mutate((tx) =>
      saveRecipeFamily(tx, id, {
        familyId,
        label,
        description: '',
        language,
        originStatus: 'unknown',
        originNote: '',
        members: [
          {
            localName: detail.recipe.dishLocalName ?? detail.recipe.title,
            language: null,
            placeId: null,
            keyDifferences: [],
          },
        ],
        claims: [],
      }),
    );
  };

  const originText = (status: 'agreed' | 'disputed' | 'unknown') => t(`family.origin.${status}`);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('family.title') }} />
      <Text variant="bodyMedium" style={muted}>
        {t('family.body')}
      </Text>

      {family ? (
        <Card padded testID="family-current">
          <Text variant="titleMedium">{family.canonicalLabel}</Text>
          {family.descriptionI18n ? (
            <Text variant="bodyMedium">
              {family.descriptionI18n[language] ?? Object.values(family.descriptionI18n)[0]}
            </Text>
          ) : null}
          <Text variant="labelLarge" testID="family-origin-status">
            {`${t('family.originTitle')}: ${originText(family.originStatus)}`}
          </Text>
          {family.originNotesI18n ? (
            <Text variant="bodySmall" style={muted}>
              {family.originNotesI18n[language] ?? Object.values(family.originNotesI18n)[0]}
            </Text>
          ) : null}
          <Divider />
          {family.members.map((member) => (
            <View key={member.id} testID={`family-member-${member.localName}`}>
              <Text variant="bodyLarge">{member.localName}</Text>
              {member.keyDifferencesI18n.map((diff, i) => (
                <Text key={i} variant="bodySmall" style={muted}>
                  {`• ${diff[language] ?? Object.values(diff)[0] ?? ''}`}
                </Text>
              ))}
            </View>
          ))}
          {relatives.length > 0 ? (
            <>
              <Divider />
              <Text variant="labelLarge">{t('family.recipes')}</Text>
              <View style={styles.relatives}>
                {relatives.map((recipe) => (
                  <Chip
                    key={recipe.id}
                    icon="book-open-variant-outline"
                    onPress={() =>
                      router.push({ pathname: '/recipe/[id]', params: { id: recipe.id } })
                    }
                    testID={`family-recipe-${recipe.id}`}
                  >
                    {titles.get(recipe.id)?.title ?? recipe.title}
                  </Chip>
                ))}
              </View>
            </>
          ) : null}
        </Card>
      ) : (
        <Text style={muted} testID="family-none">
          {t('family.none')}
        </Text>
      )}

      {email === null ? <SignInHint testID="family-sign-in" /> : null}
      <Button
        mode="contained"
        icon="creation-outline"
        loading={busy}
        disabled={busy || email === null}
        onPress={() => void ask()}
        testID="family-run"
      >
        {busy ? t('family.working') : t('family.run')}
      </Button>
      {error ? (
        <HelperText type="error" testID="family-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}

      {draft ? (
        <Card padded testID="family-draft">
          <Text variant="labelLarge" style={muted}>
            {t('family.draftNote')}
          </Text>
          <Text variant="titleMedium">{draft.familyLabel}</Text>
          {draft.description ? <Text variant="bodyMedium">{draft.description}</Text> : null}
          <Text variant="labelLarge" testID="family-draft-origin">
            {`${t('family.originTitle')}: ${originText(draft.originStatus)}`}
          </Text>
          {draft.originNote ? (
            <Text variant="bodySmall" style={muted}>
              {draft.originNote}
            </Text>
          ) : null}
          {draft.claims.map((claim, i) => (
            <Text key={i} variant="bodySmall" style={muted}>
              {`${claim.placeName}: ${claim.note}`}
            </Text>
          ))}
          <Divider />
          {draft.members.map((member, i) => (
            <View key={i}>
              <Text variant="bodyLarge">
                {[member.localName, member.placeName].filter(Boolean).join(', ')}
              </Text>
              {member.keyDifferences.map((diff, j) => (
                <Text key={j} variant="bodySmall" style={muted}>
                  {`• ${diff}`}
                </Text>
              ))}
            </View>
          ))}
          <Button mode="contained" onPress={saveDraft} testID="family-save">
            {t('family.save')}
          </Button>
          <Button onPress={() => setDraft(null)} testID="family-discard">
            {t('family.discard')}
          </Button>
        </Card>
      ) : null}

      {families.length > 0 ? (
        <View style={styles.card}>
          <Text variant="titleSmall">{t('family.joinTitle')}</Text>
          <View style={styles.chips}>
            {families.map((item) => (
              <Chip
                key={item.id}
                selected={family?.id === item.id}
                onPress={() => join(item.id, item.label)}
                testID={`family-join-${item.id}`}
              >
                {`${item.label} (${item.members})`}
              </Chip>
            ))}
          </View>
        </View>
      ) : null}
      <Button onPress={() => router.back()}>{t('family.back')}</Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  relatives: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  card: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
