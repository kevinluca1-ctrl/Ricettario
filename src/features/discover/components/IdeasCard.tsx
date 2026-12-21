// "Ideas from the AI": dish names that fit what is at home and the user's diets. A name leads to
// the online search or to an empty recipe; nothing is saved here.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useAccount } from '@/features/account/useAccount';
import { suggestIdeasWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { Ideas } from '@/features/import/ai/ideas';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { ActionSheet, Card, ListRow } from '@/ui';

const SIGN_IN = 'import.errors.ai_sign_in';

type Idea = Ideas['ideas'][number];
type Props = {
  foods: readonly string[];
  diets: readonly string[];
  without: readonly string[];
  /** Titles the user has, so the ideas are new. */
  known: readonly string[];
};

export function IdeasCard({ foods, diets, without, known }: Props) {
  const { t } = useTranslation('discover');
  const { t: tr } = useTranslation('recipes');
  const theme = useTheme();
  const { language } = useLanguage();
  const { email } = useAccount();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [seen, setSeen] = useState<string[]>([]);
  const [picked, setPicked] = useState<string | null>(null);

  const ask = async () => {
    setBusy(true);
    setError(null);
    const answer = await suggestIdeasWithAi({
      foods: foods.slice(0, 80).map((food) => food.slice(0, 80)),
      diets: [...diets],
      without: [...without],
      known: [...seen, ...known].slice(0, 60).map((title) => title.slice(0, 120)),
      uiLanguage: language,
    });
    setBusy(false);
    if (!answer.ok) {
      setError(answer.error);
      return;
    }
    setIdeas(answer.data);
    setSeen((before) => [...answer.data.map((idea) => idea.name), ...before]);
  };

  return (
    <Card testID="ideas-card">
      {ideas.map((idea, index) => (
        <ListRow
          key={idea.name}
          divider={index > 0}
          icon="creation-outline"
          title={idea.name}
          description={[
            idea.why,
            idea.missing.length > 0
              ? t('tonight.missingList', { list: idea.missing.join(', ') })
              : t('tonight.allHome'),
          ]
            .filter(Boolean)
            .join(' ')}
          onPress={() => setPicked(idea.name)}
          testID={`idea-${index}`}
        />
      ))}
      <Button
        icon="creation-outline"
        loading={busy}
        disabled={busy || email === null || foods.length === 0}
        onPress={() => void ask()}
        contentStyle={styles.button}
        testID="ideas-ask"
      >
        {busy ? t('ideas.working') : ideas.length > 0 ? t('ideas.more') : t('ideas.ask')}
      </Button>
      {ideas.length === 0 ? (
        <Text variant="bodySmall" style={[styles.hint, { color: theme.colors.onSurfaceVariant }]}>
          {email === null ? tr(SIGN_IN) : foods.length === 0 ? t('ideas.noStock') : t('ideas.hint')}
        </Text>
      ) : null}
      {error ? (
        <HelperText type="error" testID="ideas-error">
          {tr(`import.errors.${error}`)}
        </HelperText>
      ) : null}
      <ActionSheet
        visible={picked !== null}
        onDismiss={() => setPicked(null)}
        title={picked ?? ''}
        groups={[
          [
            {
              key: 'find',
              icon: 'magnify',
              title: t('dish.find'),
              description: t('dish.findHint'),
              onPress: () =>
                router.push({ pathname: '/recipe/import', params: { meal: picked ?? '' } }),
              testID: 'idea-find',
            },
            {
              key: 'write',
              icon: 'pencil-outline',
              title: t('dish.write'),
              description: t('dish.writeHint'),
              onPress: () =>
                router.push({ pathname: '/recipe/new', params: { title: picked ?? '' } }),
              testID: 'idea-write',
            },
          ],
        ]}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48 },
  hint: { paddingHorizontal: spacing.md, paddingBottom: 12, textAlign: 'center' },
});
