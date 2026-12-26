import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, HelperText, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { MissingPage } from '@/components/MissingPage';
import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { listIngredients } from '@/db/repositories/ingredients';
import { getRecipe, type RecipeDetail } from '@/db/repositories/recipes';
import {
  deleteTranslation,
  listTranslations,
  saveTranslation,
} from '@/db/repositories/translations';
import { useAiAccess } from '@/features/account/useAiAccess';
import { translateWithAi, type AiError } from '@/features/import/ai/aiClient';
import { AiHint } from '@/features/import/components/AiHint';
import { useLeaveGuard } from '@/features/recipes/components/form/useLeaveGuard';
import { targetParams } from '@/features/import/target';
import {
  ingredientGlossary,
  ingredientLines,
  knownTexts,
  recipeTexts,
} from '@/features/translation/recipeTexts';
import {
  clearPendingTranslation,
  pendingTranslation,
  startValues,
} from '@/features/translation/sourceTexts';
import { isLanguage, type Language } from '@/i18n/languages';
import { HelpButton } from '@/features/help/HelpButton';
import { spacing } from '@/theme';
import { FormScroll, Card, ConfirmDialog, StableTextInput } from '@/ui';

/**
 * A recipe in another language: every text of the original with a field below it. Signed in, the
 * AI fills the empty ones when the screen opens; without an account the user types them. Saved
 * beside the original (docs/adr/0016).
 */
export default function TranslateScreen() {
  const { id, to, share } = useLocalSearchParams<{ id: string; to: string; share?: string }>();
  const db = useDb();
  // Read once: what is typed here must not be replaced by a refresh.
  const [detail] = useState(() => getRecipe(db, id));
  if (!detail || !isLanguage(to)) return <MissingPage kind="recipe" />;
  return <Translate key={to} detail={detail} to={to} share={share === '1'} />;
}

type Props = {
  detail: RecipeDetail;
  to: Language;
  /** Opened from the share dialog: go back there. */
  share: boolean;
};

function Translate({ detail, to, share }: Props) {
  const { t } = useTranslation('recipes');
  const { t: tc } = useTranslation();
  const theme = useTheme();
  const db = useDb();
  const mutate = useDbMutation();
  const { blocked, ready } = useAiAccess();
  const id = detail.recipe.id;
  const texts = recipeTexts(detail);
  const [saved] = useState(
    () => listTranslations(db, id).find((row) => row.language === to) ?? null,
  );
  // Words an import found in a source in this language.
  const [source] = useState(() => pendingTranslation(id, to) ?? {});
  useEffect(clearPendingTranslation, []);
  const [foods] = useState(() => new Map(listIngredients(db).map((food) => [food.id, food])));
  const [values, setValues] = useState<Record<string, string>>(() =>
    startValues(knownTexts(detail, foods, to), saved, source),
  );
  const taken = Object.keys(source).length;
  /** No text was typed by hand: the translation is the AI's. */
  const [fromAi, setFromAi] = useState(taken === 0 && (saved?.fromAi ?? true));
  const [usedAi, setUsedAi] = useState(false);
  const [changed, setChanged] = useState(taken > 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const leave = useLeaveGuard(changed && !leaving);
  const muted = { color: theme.colors.onSurfaceVariant };
  const empty = texts.filter(({ text }) => !values[text]?.trim());

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const fill = async () => {
    const wanted = empty.map(({ text }) => text);
    if (wanted.length === 0 || busy) return;
    setBusy(true);
    setError(null);
    const glossary = ingredientGlossary(
      ingredientLines(detail),
      foods,
      detail.recipe.languageOriginal,
      to,
    );
    const result = await translateWithAi({
      texts: wanted,
      to,
      ...(glossary.length > 0 ? { glossary } : {}),
    });
    if (!alive.current) return;
    setBusy(false);
    if (!result.ok) return setError(result.error);
    // A text typed while the AI was working stays.
    setValues((now) => {
      const next = { ...now };
      wanted.forEach((text, index) => {
        if (!next[text]?.trim()) next[text] = result.texts[index] ?? '';
      });
      return next;
    });
    setUsedAi(true);
    setChanged(true);
  };

  // Opening this screen is the request for a translation, so the AI starts by itself, once.
  const start = useRef(fill);
  useEffect(() => {
    start.current = fill;
  });
  const started = useRef(false);
  useEffect(() => {
    if (!ready || blocked !== null || started.current) return;
    started.current = true;
    void start.current();
  }, [ready, blocked]);

  // Leaves in an effect, when the leave guard is off.
  const done = useCallback(
    () =>
      router.dismissTo({
        pathname: '/recipe/[id]',
        params: { id, lang: to, ...(share ? { share: '1' } : {}) },
      }),
    [id, share, to],
  );
  useEffect(() => {
    if (leaving) done();
  }, [leaving, done]);

  const save = () => {
    // Only what belongs to the recipe as it is now; texts of older versions are dropped.
    const now = Object.fromEntries(texts.map(({ text }) => [text, values[text] ?? '']));
    mutate((tx) =>
      saveTranslation(tx, id, to, { texts: now, fromAi: fromAi && (usedAi || !!saved) }),
    );
    setLeaving(true);
  };

  return (
    <>
      <Stack.Screen
        options={{
          title: t('translate.title', { language: tc(`language.${to}`) }),
          headerRight: () => (
            <View style={styles.actions}>
              <HelpButton topic="translate" />
              <Button
                mode="contained-tonal"
                onPress={save}
                disabled={busy || empty.length === texts.length}
                testID="save-translation"
              >
                {t('form.save')}
              </Button>
            </View>
          ),
        }}
      />
      <FormScroll contentContainerStyle={styles.content}>
        <Card padded testID="translate-status">
          <Text variant="bodyMedium">
            {t(saved ? 'translate.editBody' : 'translate.body', { language: tc(`language.${to}`) })}
          </Text>
          {taken > 0 ? (
            <Text variant="bodyMedium" testID="translate-from-source">
              {t('translate.fromSource', { count: taken })}
            </Text>
          ) : null}
          {busy ? (
            <View style={styles.busy} testID="translate-busy">
              <ActivityIndicator />
              <Text variant="bodyMedium" style={styles.flex}>
                {t('translate.busy')}
              </Text>
            </View>
          ) : null}
          {!busy && empty.length > 0 && blocked === null ? (
            <Button
              mode="contained-tonal"
              icon="creation-outline"
              onPress={() => void fill()}
              testID="translate-fill"
            >
              {t('translate.fill', { count: empty.length })}
            </Button>
          ) : null}
          {ready && blocked !== null && empty.length > 0 ? (
            <>
              <Text variant="bodySmall" style={muted}>
                {t('translate.byHand')}
              </Text>
              <AiHint blocked={blocked} testID="translate-sign-in" />
            </>
          ) : null}
          {!busy && taken === 0 ? (
            <Button
              mode="text"
              icon="file-import-outline"
              onPress={() =>
                router.replace({
                  pathname: '/recipe/import',
                  params: targetParams({ kind: 'translation', of: id, to }),
                })
              }
              testID="translate-import"
            >
              {t('translate.import')}
            </Button>
          ) : null}
          {saved && !busy ? (
            <Button
              mode="text"
              icon="pencil-outline"
              onPress={() => router.replace({ pathname: '/recipe/[id]/edit', params: { id } })}
              testID="translate-edit-original"
            >
              {t('translate.editOriginal')}
            </Button>
          ) : null}
          {error ? (
            <HelperText type="error" testID="translate-error">
              {t(`import.errors.${error}`)}
            </HelperText>
          ) : null}
        </Card>

        {texts.map(({ text, kind }, index) => {
          const heading = kind !== texts[index - 1]?.kind;
          return (
            <View key={text} style={styles.text}>
              {heading ? <Text variant="titleMedium">{t(`translate.kinds.${kind}`)}</Text> : null}
              <Text variant="bodySmall" style={muted}>
                {text}
              </Text>
              <StableTextInput
                multiline
                value={values[text] ?? ''}
                accessibilityLabel={text}
                onChangeText={(value) => {
                  setValues((now) => ({ ...now, [text]: value }));
                  setFromAi(false);
                  setChanged(true);
                }}
                testID={`translate-text-${index}`}
              />
            </View>
          );
        })}
        {saved ? (
          <Button
            icon="delete-outline"
            textColor={theme.colors.error}
            onPress={() => setAsking(true)}
            testID="translate-delete"
          >
            {t('translate.delete')}
          </Button>
        ) : null}
      </FormScroll>

      <ConfirmDialog
        visible={asking}
        title={t('translate.deleteTitle')}
        body={t('translate.deleteBody')}
        cancelLabel={t('detail.cancel')}
        confirmLabel={t('detail.delete')}
        onCancel={() => setAsking(false)}
        onConfirm={() => {
          setAsking(false);
          mutate((tx) => deleteTranslation(tx, id, to));
          setLeaving(true);
        }}
        destructive
        confirmTestID="translate-delete-confirm"
      />
      <ConfirmDialog
        visible={leave.asking}
        title={t('form.discardTitle')}
        body={t('form.discardBody')}
        cancelLabel={t('form.keepEditing')}
        confirmLabel={t('form.discard')}
        onCancel={leave.keepEditing}
        onConfirm={leave.discard}
        destructive
        confirmTestID="discard-changes"
      />
    </>
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center' },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  text: { gap: 4 },
  busy: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  flex: { flex: 1 },
});
