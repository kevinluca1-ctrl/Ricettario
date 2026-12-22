import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, HelperText, RadioButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useAccount } from '@/features/account/useAccount';
import { recognizeDishWithAi, type AiError } from '@/features/import/ai/aiClient';
import type { Recognition } from '@/features/import/ai/recognize';
import { parseDraft } from '@/features/import/draft';
import { scanToFile } from '@/features/import/filePrep';
import { setPendingShare } from '@/features/import/shared';
import type { TargetParams } from '@/features/import/target';
import { usePhotoPicker } from '@/features/photos/usePhotoPicker';
import { useLanguage } from '@/i18n/LanguageProvider';
import { deletePhotoFiles } from '@/lib/photoFiles';
import { spacing } from '@/theme';
import { Card, Chip, EmptyState } from '@/ui';

/**
 * Recognise a dish from a photo (docs/PLAN.md 6.1): up to three candidates, the likely
 * ingredients and only the questions that matter. The user chooses; the result goes to the
 * normal import review or to a TheMealDB search. The photo is sent for this one call and
 * is not kept.
 */
export default function RecognizeScreen() {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language } = useLanguage();
  const { email } = useAccount();
  // A variant that starts from a photo stays one on the way back.
  const target = useLocalSearchParams<TargetParams>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<AiError | null>(null);
  const [result, setResult] = useState<Recognition | null>(null);
  const [candidate, setCandidate] = useState(0);
  const [ingredients, setIngredients] = useState<string[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const muted = { color: theme.colors.onSurfaceVariant };

  const recognize = async (paths: string[]) => {
    const path = paths[0];
    if (!path) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const file = await scanToFile(path);
      if (file.kind !== 'image') throw new Error('not an image');
      const answer = await recognizeDishWithAi({
        image: { mediaType: 'image/jpeg', data: file.data },
        uiLanguage: language,
      });
      if (!answer.ok) {
        setError(answer.error);
      } else {
        setResult(answer.data);
        setCandidate(0);
        setIngredients(answer.data.likelyIngredients);
        setAnswers({});
      }
    } catch {
      setError('ai_offline');
    } finally {
      // The photo was only for this question.
      deletePhotoFiles(paths);
      setBusy(false);
    }
  };

  const picker = usePhotoPicker((stored) => void recognize(stored.map((photo) => photo.path)));
  const chosen = result?.candidates[candidate] ?? null;

  const toDraft = () => {
    if (!chosen) return;
    const notes = (result?.questions ?? [])
      .filter((question) => answers[question.id])
      .map((question) => `${question.question} ${answers[question.id]}`)
      .join('\n');
    const parsed = parseDraft({
      title: { value: chosen.name, confidence: 'medium' },
      language,
      notes: notes || null,
      ingredients: ingredients.map((name) => ({ rawText: name, name, confidence: 'medium' })),
      source: { kind: 'photo_text', name: t('recognize.sourceName') },
    });
    if (!parsed.ok) {
      setError('ai_invalid');
      return;
    }
    setPendingShare({ kind: 'draft', draft: parsed.draft });
    router.replace({ pathname: '/recipe/import', params: target });
  };

  const searchKnown = () => {
    if (!chosen) return;
    setPendingShare({ kind: 'mealSearch', query: chosen.name });
    router.replace({ pathname: '/recipe/import', params: target });
  };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Stack.Screen options={{ title: t('recognize.title') }} />
      {result ? null : (
        <EmptyState icon="camera-iris" title={t('recognize.entry')} body={t('recognize.body')}>
          {email === null ? (
            <HelperText type="info" testID="recognize-sign-in">
              {t('import.errors.ai_sign_in')}
            </HelperText>
          ) : null}
          <Button
            mode="contained"
            icon="camera-outline"
            disabled={busy || email === null}
            onPress={() => void picker.fromCamera()}
            testID="recognize-camera"
          >
            {t('photos.camera')}
          </Button>
          <Button
            mode="outlined"
            icon="image-multiple-outline"
            disabled={busy || email === null}
            onPress={() => void picker.fromGallery()}
            testID="recognize-gallery"
          >
            {t('photos.gallery')}
          </Button>
        </EmptyState>
      )}
      {busy ? (
        <Text style={muted} testID="recognize-busy">
          {t('recognize.working')}
        </Text>
      ) : null}
      {error ? (
        <HelperText type="error" testID="recognize-error">
          {t(`import.errors.${error}`)}
        </HelperText>
      ) : null}
      {picker.error ? <HelperText type="error">{t(`photos.${picker.error}`)}</HelperText> : null}

      {result ? (
        <>
          <Text variant="titleSmall">{t('recognize.candidates')}</Text>
          <RadioButton.Group
            value={String(candidate)}
            onValueChange={(value) => setCandidate(Number(value))}
          >
            {result.candidates.map((item, index) => (
              <Card key={index} style={styles.candidate} testID={`recognize-candidate-${index}`}>
                <RadioButton value={String(index)} />
                <View style={styles.flex}>
                  <Text variant="bodyLarge">{item.name}</Text>
                  <Text variant="bodySmall" style={muted}>
                    {[t(`recognize.confidence.${item.confidence}`), item.why]
                      .filter(Boolean)
                      .join(': ')}
                  </Text>
                </View>
              </Card>
            ))}
          </RadioButton.Group>

          {result.questions.map((question) => (
            <View
              key={question.id}
              style={styles.question}
              testID={`recognize-question-${question.id}`}
            >
              <Text variant="titleSmall">{question.question}</Text>
              <View style={styles.chips}>
                {question.options.map((option) => (
                  <Chip
                    key={option}
                    selected={answers[question.id] === option}
                    onPress={() => setAnswers({ ...answers, [question.id]: option })}
                  >
                    {option}
                  </Chip>
                ))}
              </View>
            </View>
          ))}

          {result.likelyIngredients.length > 0 ? (
            <View style={styles.question}>
              <Text variant="titleSmall">{t('recognize.ingredients')}</Text>
              <View style={styles.chips}>
                {result.likelyIngredients.map((name) => {
                  const on = ingredients.includes(name);
                  return (
                    <Chip
                      key={name}
                      selected={on}
                      onPress={() =>
                        setIngredients(
                          on ? ingredients.filter((item) => item !== name) : [...ingredients, name],
                        )
                      }
                      testID={`recognize-ingredient-${name}`}
                    >
                      {name}
                    </Chip>
                  );
                })}
              </View>
            </View>
          ) : null}

          <Button mode="contained" onPress={toDraft} testID="recognize-continue">
            {t('recognize.continue')}
          </Button>
          <Button mode="outlined" icon="magnify" onPress={searchKnown} testID="recognize-search">
            {t('recognize.search')}
          </Button>
          <Text variant="bodySmall" style={muted}>
            {t('recognize.note')}
          </Text>
        </>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  candidate: { flexDirection: 'row', alignItems: 'center', padding: 12, marginBottom: spacing.sm },
  flex: { flex: 1 },
  question: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
