import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { listPlaces, listThemes } from '@/db/repositories/atlas';
import { listIngredients } from '@/db/repositories/ingredients';
import { createRecipe } from '@/db/repositories/recipes';
import { listTerms } from '@/db/repositories/terms';
import {
  applyAnswers,
  emptyAnswers,
  questionsToAsk,
  type ImportAnswers,
} from '@/features/import/applyAnswers';
import { ImportLinkStep } from '@/features/import/components/ImportLinkStep';
import { ImportQuestionsStep } from '@/features/import/components/ImportQuestionsStep';
import { ImportSourcePanel } from '@/features/import/components/ImportSourcePanel';
import type { DraftRecipe } from '@/features/import/draft';
import { mapDraft, type Catalog, type MappedDraft } from '@/features/import/mapDraft';
import { importFromUrl, type UrlImportError } from '@/features/import/urlImport';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues, type RecipeFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import { useLanguage } from '@/i18n/LanguageProvider';

type Stage =
  | { step: 'link'; loading: boolean; error: UrlImportError | null }
  | { step: 'questions'; draft: DraftRecipe; catalog: Catalog; mapped: MappedDraft }
  | { step: 'review'; draft: DraftRecipe; mapped: MappedDraft; values: RecipeFormValues };

/** Website import: link, then the open questions, then the normal form to check and save. */
export default function ImportRecipeScreen() {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const db = useDb();
  const mutate = useDbMutation();
  const [stage, setStage] = useState<Stage>({ step: 'link', loading: false, error: null });

  const read = async (text: string) => {
    setStage({ step: 'link', loading: true, error: null });
    const result = await importFromUrl(text, {
      quantityRange: (line) => t('import.questions.range', { line }),
    });
    if (!result.ok) {
      setStage({ step: 'link', loading: false, error: result.error });
      return;
    }
    const { draft } = result.envelope;
    const catalog: Catalog = {
      ingredients: listIngredients(db),
      terms: listTerms(db),
      places: listPlaces(db),
      themes: listThemes(db),
    };
    const mapped = mapDraft(draft, catalog);
    if (questionsToAsk(mapped.questions).length > 0) {
      setStage({ step: 'questions', draft, catalog, mapped });
    } else {
      const input = applyAnswers(mapped, emptyAnswers(mapped.questions));
      setStage({ step: 'review', draft, mapped, values: toFormValues(input, language) });
    }
  };

  const draftLanguage = stage.step === 'review' ? stage.draft.language : 'other';
  const onSubmit = useCallback(
    (input: RecipeInput) => {
      const languageOriginal = draftLanguage === 'other' ? language : draftLanguage;
      const id = mutate((tx) => createRecipe(tx, input, { languageOriginal }));
      router.replace({ pathname: '/recipe/[id]', params: { id } });
    },
    [mutate, language, draftLanguage],
  );

  if (stage.step === 'link') {
    return (
      <ImportLinkStep
        loading={stage.loading}
        error={stage.error}
        onRead={(text) => void read(text)}
        onTypeInstead={() => router.replace('/recipe/new')}
      />
    );
  }
  if (stage.step === 'questions') {
    const { draft, catalog, mapped } = stage;
    const done = (answers: ImportAnswers) =>
      setStage({
        step: 'review',
        draft,
        mapped,
        values: toFormValues(applyAnswers(mapped, answers), language),
      });
    return (
      <ImportQuestionsStep
        draft={draft}
        catalog={catalog}
        questions={questionsToAsk(mapped.questions)}
        onDone={done}
      />
    );
  }
  return (
    <RecipeForm
      initialValues={stage.values}
      onSubmit={onSubmit}
      unsaved
      header={<ImportSourcePanel draft={stage.draft} unplaced={stage.mapped.unplaced} />}
    />
  );
}
