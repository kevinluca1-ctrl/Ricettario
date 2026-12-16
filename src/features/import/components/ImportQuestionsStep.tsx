import { useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import { localizedName } from '@/db/repositories/ingredients';
import { useAtlas } from '@/features/atlas/useAtlas';
import { useLanguage } from '@/i18n/LanguageProvider';
import { radius, spacing } from '@/theme';

import { emptyAnswers, type ImportAnswers } from '../applyAnswers';
import type { DraftRecipe } from '../draft';
import type { Catalog, ImportQuestion } from '../mapDraft';

const SERVING_CHOICES = ['2', '4', '6', '8', '12'];

type Props = {
  draft: DraftRecipe;
  catalog: Catalog;
  questions: readonly ImportQuestion[];
  onDone: (answers: ImportAnswers) => void;
};

function Card({
  title,
  detail,
  children,
}: {
  title: string;
  detail?: string;
  children: ReactNode;
}) {
  const theme = useTheme();
  return (
    <Surface elevation={1} style={styles.card}>
      <Text variant="titleSmall">{title}</Text>
      {detail ? (
        <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
          {detail}
        </Text>
      ) : null}
      {children}
    </Surface>
  );
}

function Choice(props: { label: string; selected: boolean; onPress: () => void; testID: string }) {
  return (
    <Chip
      selected={props.selected}
      showSelectedOverlay
      onPress={props.onPress}
      testID={props.testID}
    >
      {props.label}
    </Chip>
  );
}

/**
 * Second step of the import: one card per thing the app is not sure about, answered
 * with a tap. Every question can be skipped.
 */
export function ImportQuestionsStep({ draft, catalog, questions, onDone }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language } = useLanguage();
  const { themeName, placePath } = useAtlas();
  const [answers, setAnswers] = useState(() => emptyAnswers(questions));
  const set = (patch: Partial<ImportAnswers>) =>
    setAnswers((current) => ({ ...current, ...patch }));

  const ingredientName = (id: string) => {
    const found = catalog.ingredients.find((item) => item.id === id);
    return found ? localizedName(found.names, language) : id;
  };

  const card = (question: ImportQuestion) => {
    switch (question.kind) {
      case 'reader': {
        const { id, options } = question.uncertainty;
        return (
          <Card key={id} title={question.uncertainty.question}>
            <View style={styles.choices}>
              {options.map((option) => (
                <Choice
                  key={option}
                  label={option}
                  selected={answers.reader[id] === option}
                  onPress={() => set({ reader: { ...answers.reader, [id]: option } })}
                  testID={`answer-${id}-${option}`}
                />
              ))}
            </View>
          </Card>
        );
      }
      case 'ingredient': {
        const line = question.index;
        const choose = (id: string) => set({ ingredients: { ...answers.ingredients, [line]: id } });
        return (
          <Card
            key={`ingredient-${line}`}
            title={t('import.questions.ingredient', { name: question.name })}
            detail={draft.ingredients[line]?.rawText}
          >
            <View style={styles.choices}>
              {question.candidates.map((id) => (
                <Choice
                  key={id}
                  label={ingredientName(id)}
                  selected={answers.ingredients[line] === id}
                  onPress={() => choose(id)}
                  testID={`answer-ingredient-${line}-${id}`}
                />
              ))}
              <Choice
                label={t('import.questions.asWritten')}
                selected={!answers.ingredients[line]}
                onPress={() => choose('')}
                testID={`answer-ingredient-${line}-none`}
              />
            </View>
          </Card>
        );
      }
      case 'servings':
        return (
          <Card
            key="servings"
            title={t('import.questions.servings')}
            detail={draft.yieldNote ?? undefined}
          >
            <View style={styles.choices}>
              {SERVING_CHOICES.map((value) => (
                <Choice
                  key={value}
                  label={value}
                  selected={answers.servings === value}
                  onPress={() => set({ servings: value })}
                  testID={`answer-servings-${value}`}
                />
              ))}
            </View>
            <StableTextInput
              mode="outlined"
              dense
              label={t('import.questions.otherNumber')}
              value={answers.servings}
              onChangeText={(servings) => set({ servings })}
              keyboardType="decimal-pad"
              testID="answer-servings-other"
            />
          </Card>
        );
      case 'origin':
        return (
          <Card key="origin" title={t('import.questions.origin')} detail={question.placeName}>
            <View style={styles.choices}>
              <Choice
                label={question.placeId ? placePath(question.placeId) : ''}
                selected={answers.origin}
                onPress={() => set({ origin: true })}
                testID="answer-origin-yes"
              />
              <Choice
                label={t('import.questions.no')}
                selected={!answers.origin}
                onPress={() => set({ origin: false })}
                testID="answer-origin-no"
              />
            </View>
          </Card>
        );
      case 'themes':
        return (
          <Card key="themes" title={t('import.questions.themes')}>
            <View style={styles.choices}>
              {question.themeIds.map((id) => {
                const selected = answers.themeIds.includes(id);
                return (
                  <Choice
                    key={id}
                    label={themeName(id)}
                    selected={selected}
                    onPress={() =>
                      set({
                        themeIds: selected
                          ? answers.themeIds.filter((item) => item !== id)
                          : [...answers.themeIds, id],
                      })
                    }
                    testID={`answer-theme-${id}`}
                  />
                );
              })}
            </View>
          </Card>
        );
    }
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Text variant="headlineSmall">{draft.title.value}</Text>
      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('import.questions.intro', { count: questions.length })}
      </Text>
      {questions.map(card)}
      <Button mode="contained" onPress={() => onDone(answers)} testID="import-continue">
        {t('import.questions.continue')}
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  card: { padding: spacing.md, gap: spacing.sm, borderRadius: radius.md },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
