// "Good to know" (F35): a short text about a dish, place or theme. The AI writes a draft, the user
// reads and edits it before it is saved, adds where they looked it up and marks it as checked.
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Icon, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbQuery } from '@/db/DatabaseProvider';
import {
  deleteLearnCard,
  getLearnCard,
  learnCardId,
  saveLearnCard,
} from '@/db/repositories/discover';
import { useAccount } from '@/features/account/useAccount';
import { openAccount } from '@/features/import/components/SignInHint';
import { writeLearnCardWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { LearnSubject } from '@/features/import/ai/learn';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { Card, StableTextInput, SwitchRow } from '@/ui';

type Props = {
  subject: LearnSubject;
  refId: string;
  name: string;
  /** Where it belongs, sent along so the text is about the right one. */
  context?: string;
};

type Draft = { text: string; sources: string; reviewed: boolean; fromAi: boolean };

export function LearnCard({ subject, refId, name, context = '' }: Props) {
  const { t } = useTranslation('discover');
  const { t: tr } = useTranslation('recipes');
  const { t: tc } = useTranslation();
  const theme = useTheme();
  const db = useDb();
  const { language } = useLanguage();
  const { email } = useAccount();
  const id = learnCardId(subject, refId, language);
  const card = useDbQuery(useCallback((d) => getLearnCard(d, id), [id]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const muted = { color: theme.colors.onSurfaceVariant };

  const write = async () => {
    setBusy(true);
    setError(null);
    const answer = await writeLearnCardWithAi({ subject, name, context, uiLanguage: language });
    setBusy(false);
    if (answer.ok) {
      setDraft({ text: answer.data.text, sources: '', reviewed: false, fromAi: true });
    } else setError(answer.error);
  };

  return (
    <Card padded testID="learn-card">
      <View style={styles.head}>
        <Icon source="lightbulb-on-outline" size={20} color={theme.colors.primary} />
        <Text variant="titleMedium">{t('learn.title')}</Text>
      </View>
      {card ? (
        <>
          <Text variant="bodyMedium">{card.text}</Text>
          {card.sources ? (
            <Text variant="bodySmall" style={muted}>
              {t('learn.sourcesLine', { text: card.sources })}
            </Text>
          ) : null}
          <View style={styles.badge} testID="learn-badge">
            <Icon
              source={card.reviewed ? 'check-decagram-outline' : 'creation-outline'}
              size={16}
              color={card.reviewed ? theme.colors.secondary : theme.colors.onSurfaceVariant}
            />
            <Text variant="labelMedium" style={muted}>
              {card.reviewed ? t('learn.reviewed') : t('learn.unreviewed')}
            </Text>
          </View>
          {subject === 'dish' ? (
            <Text variant="bodySmall" style={muted}>
              {t('learn.inRecipes')}
            </Text>
          ) : null}
          <Button
            icon="pencil-outline"
            style={styles.start}
            onPress={() => setDraft(card)}
            testID="learn-edit"
          >
            {t('learn.edit')}
          </Button>
        </>
      ) : (
        <>
          <Text variant="bodyMedium" style={muted}>
            {t('learn.empty')}
          </Text>
          <View style={styles.buttons}>
            {email === null ? (
              <Button
                mode="contained-tonal"
                icon="account-circle-outline"
                onPress={openAccount}
                testID="learn-sign-in"
              >
                {tc('signIn.title')}
              </Button>
            ) : (
              <Button
                mode="contained-tonal"
                icon="creation-outline"
                loading={busy}
                disabled={busy}
                onPress={() => void write()}
                testID="learn-write"
              >
                {busy ? t('learn.working') : t('learn.write')}
              </Button>
            )}
            <Button
              icon="pencil-outline"
              onPress={() => setDraft({ text: '', sources: '', reviewed: false, fromAi: false })}
              testID="learn-own"
            >
              {t('learn.own')}
            </Button>
          </View>
          {error ? (
            <HelperText type="error" testID="learn-error">
              {tr(`import.errors.${error}`)}
            </HelperText>
          ) : null}
        </>
      )}
      {draft ? (
        <Portal>
          <Dialog visible onDismiss={() => setDraft(null)} style={styles.dialog}>
            <Dialog.Title>{name}</Dialog.Title>
            <Dialog.ScrollArea style={styles.scroll}>
              <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.form}>
                {draft.fromAi && !card ? (
                  <Text variant="bodySmall" style={muted}>
                    {t('learn.draftHint')}
                  </Text>
                ) : null}
                <StableTextInput
                  multiline
                  label={t('learn.textLabel')}
                  value={draft.text}
                  onChangeText={(text) => setDraft((now) => (now ? { ...now, text } : now))}
                  testID="learn-text"
                />
                <StableTextInput
                  label={t('learn.sourcesLabel')}
                  value={draft.sources}
                  onChangeText={(sources) => setDraft((now) => (now ? { ...now, sources } : now))}
                  testID="learn-sources"
                />
                <View style={styles.switch}>
                  <SwitchRow
                    title={t('learn.checked')}
                    value={draft.reviewed}
                    onChange={(reviewed) => setDraft((now) => (now ? { ...now, reviewed } : now))}
                    testID="learn-reviewed"
                  />
                </View>
              </ScrollView>
            </Dialog.ScrollArea>
            <Dialog.Actions>
              {card ? (
                <Button
                  textColor={theme.colors.error}
                  onPress={() => {
                    deleteLearnCard(db, id);
                    setDraft(null);
                  }}
                  testID="learn-delete"
                >
                  {t('learn.delete')}
                </Button>
              ) : null}
              <Button onPress={() => setDraft(null)}>{t('learn.cancel')}</Button>
              <Button
                mode="contained"
                disabled={draft.text.trim() === ''}
                onPress={() => {
                  saveLearnCard(db, {
                    id,
                    text: draft.text,
                    sources: draft.sources,
                    reviewed: draft.reviewed,
                    fromAi: draft.fromAi,
                  });
                  setDraft(null);
                }}
                testID="learn-save"
              >
                {t('learn.save')}
              </Button>
            </Dialog.Actions>
          </Dialog>
        </Portal>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  start: { alignSelf: 'flex-start' },
  dialog: { maxHeight: '92%' },
  scroll: { paddingHorizontal: 0 },
  form: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: 12 },
  switch: { marginHorizontal: -spacing.md },
});
