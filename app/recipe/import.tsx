import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAccount } from '@/features/account/useAccount';
import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { listPlaces, listThemes } from '@/db/repositories/atlas';
import { listIngredients } from '@/db/repositories/ingredients';
import { addRecipePhotos } from '@/db/repositories/photos';
import { createRecipe } from '@/db/repositories/recipes';
import { listTerms } from '@/db/repositories/terms';
import {
  applyAnswers,
  emptyAnswers,
  questionsToAsk,
  type ImportAnswers,
} from '@/features/import/applyAnswers';
import { readWithAi, type AiError } from '@/features/import/ai/aiClient';
import { coverCandidate } from '@/features/import/coverPhoto';
import { downloadCoverPhoto } from '@/features/import/coverPhotoClient';
import { ImportLinkStep } from '@/features/import/components/ImportLinkStep';
import { ImportQuestionsStep } from '@/features/import/components/ImportQuestionsStep';
import { ImportSourcePanel } from '@/features/import/components/ImportSourcePanel';
import type { DraftRecipe } from '@/features/import/draft';
import { mapDraft, type Catalog, type MappedDraft } from '@/features/import/mapDraft';
import { findUrl, importFromUrl, type UrlImportError } from '@/features/import/urlImport';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues, type RecipeFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import { useLanguage } from '@/i18n/LanguageProvider';

type Stage =
  | {
      step: 'link';
      loading: boolean;
      error: UrlImportError | AiError | null;
      /** Visible text of a page that loaded but had no recipe data: input for the AI reader. */
      pageText: string | null;
    }
  | { step: 'questions'; draft: DraftRecipe; catalog: Catalog; mapped: MappedDraft }
  | { step: 'review'; draft: DraftRecipe; mapped: MappedDraft; values: RecipeFormValues };

/** Website import: link, then the open questions, then the normal form to check and save. */
export default function ImportRecipeScreen() {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const db = useDb();
  const mutate = useDbMutation();
  const { email } = useAccount();
  const [useCover, setUseCover] = useState(false);
  const [stage, setStage] = useState<Stage>({
    step: 'link',
    loading: false,
    error: null,
    pageText: null,
  });

  const read = async (text: string) => {
    setStage({ step: 'link', loading: true, error: null, pageText: null });
    const result = await importFromUrl(text, {
      quantityRange: (line) => t('import.questions.range', { line }),
    });
    if (!result.ok) {
      setStage({
        step: 'link',
        loading: false,
        error: result.error,
        pageText: result.text ?? null,
      });
      return;
    }
    proceed(result.envelope.draft);
  };

  /** The AI reader gets the page text or the pasted text; its draft goes the same way. */
  const readAi = async (text: string, pasted: string) => {
    setStage({ step: 'link', loading: true, error: null, pageText: text });
    const result = await readWithAi({
      text,
      url: findUrl(pasted),
      uiLanguage: language,
    });
    if (!result.ok) {
      setStage({ step: 'link', loading: false, error: result.error, pageText: text });
      return;
    }
    proceed(result.envelope.draft);
  };

  const proceed = (draft: DraftRecipe) => {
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
  const cover = stage.step === 'review' ? coverCandidate(stage.draft) : null;
  const onSubmit = useCallback(
    async (input: RecipeInput) => {
      const languageOriginal = draftLanguage === 'other' ? language : draftLanguage;
      const id = mutate((tx) => createRecipe(tx, input, { languageOriginal }));
      if (cover && useCover) {
        try {
          const stored = await downloadCoverPhoto(cover.url, cover.attribution);
          mutate((tx) => addRecipePhotos(tx, id, [stored]));
        } catch {
          // Offline or refused: the recipe is saved without the photo.
        }
      }
      router.replace({ pathname: '/recipe/[id]', params: { id } });
    },
    [mutate, language, draftLanguage, cover, useCover],
  );

  if (stage.step === 'link') {
    return (
      <ImportLinkStep
        loading={stage.loading}
        error={stage.error}
        pageText={stage.pageText}
        signedIn={email !== null}
        onRead={(text) => void read(text)}
        onReadWithAi={(text, pasted) => void readAi(text, pasted)}
        onOpenSettings={() => router.push('/settings')}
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
      header={
        <ImportSourcePanel
          draft={stage.draft}
          unplaced={stage.mapped.unplaced}
          cover={cover}
          useCover={useCover}
          onUseCoverChange={setUseCover}
        />
      }
    />
  );
}
