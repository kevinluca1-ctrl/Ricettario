// "Ideas from the AI": dish names that fit what is at home and the user's diets. A name leads to
// the start of a new recipe; nothing is saved here.
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
import { Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useAiAccess } from '@/features/account/useAiAccess';
import { DietConsentDialog } from '@/features/diets/DietConsentDialog';
import { hasDiet, type DietWords } from '@/features/diets/dietWords';
import { useDietConsent } from '@/features/diets/useDietConsent';
import { AiHint } from '@/features/import/components/AiHint';
import { suggestIdeasWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { Ideas } from '@/features/import/ai/ideas';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Card, ListRow } from '@/ui';

type Idea = Ideas['ideas'][number];
type Props = {
  foods: readonly string[];
  /** Titles the user has, so the ideas are new. */
  known: readonly string[];
};

export function IdeasCard({ foods, known }: Props) {
  const { t } = useTranslation('discover');
  const { t: tr } = useTranslation('recipes');
  const theme = useTheme();
  const { language } = useLanguage();
  const { blocked } = useAiAccess();
  const diet = useDietConsent();
  const hasProfile = hasDiet(diet.profile);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [seen, setSeen] = useState<string[]>([]);

  const ask = async (words: DietWords) => {
    setBusy(true);
    setError(null);
    const answer = await suggestIdeasWithAi({
      foods: foods.slice(0, 80).map((food) => food.slice(0, 80)),
      ...words,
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

  if (blocked !== null) {
    return (
      <Card testID="ideas-card">
        <AiHint inCard blocked={blocked} testID="ideas-sign-in" />
      </Card>
    );
  }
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
          onPress={() => router.push({ pathname: '/recipe/import', params: { title: idea.name } })}
          testID={`idea-${index}`}
        />
      ))}
      <Button
        icon="creation-outline"
        loading={busy}
        disabled={busy || foods.length === 0}
        onPress={() => diet.withDiet((words) => void ask(words))}
        contentStyle={styles.button}
        testID="ideas-ask"
      >
        {busy ? t('ideas.working') : ideas.length > 0 ? t('ideas.more') : t('ideas.ask')}
      </Button>
      {ideas.length === 0 ? (
        <Text variant="bodySmall" style={[styles.hint, { color: theme.colors.onSurfaceVariant }]}>
          {foods.length === 0
            ? t('ideas.noStock')
            : hasProfile && diet.consent === 'yes'
              ? t('ideas.hintDiet')
              : t('ideas.hint')}
        </Text>
      ) : null}
      {hasProfile && diet.consent === 'no' && foods.length > 0 ? (
        <Text
          variant="bodySmall"
          style={[styles.hint, { color: theme.colors.onSurfaceVariant }]}
          testID="ideas-unfit"
        >
          {t('ideas.unfit')}
        </Text>
      ) : null}
      {error ? (
        <HelperText type="error" testID="ideas-error">
          {tr(`import.errors.${error}`)}
        </HelperText>
      ) : null}
      <DietConsentDialog question={diet.question} />
    </Card>
  );
}

const styles = StyleSheet.create({
  button: { minHeight: 48 },
  hint: { paddingHorizontal: spacing.md, paddingBottom: 12, textAlign: 'center' },
});
