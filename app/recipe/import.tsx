import { router } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useAccount } from '@/features/account/useAccount';
import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { listPlaces, listThemes } from '@/db/repositories/atlas';
import { listIngredients } from '@/db/repositories/ingredients';
import { PhotoViewer } from '@/features/photos/PhotoViewer';
import { addRecipePhotos, addStepPhotos } from '@/db/repositories/photos';
import { getStepsWithPhotos } from '@/db/repositories/steps';
import { createRecipe } from '@/db/repositories/recipes';
import { listTerms } from '@/db/repositories/terms';
import {
  applyAnswers,
  emptyAnswers,
  questionsToAsk,
  type ImportAnswers,
} from '@/features/import/applyAnswers';
import {
  readFilesWithAi,
  readWithAi,
  translateWithAi,
  type AiError,
} from '@/features/import/ai/aiClient';
import { MAX_FILES } from '@/features/import/ai/extract';
import { searchMeals } from '@/features/import/ai/mealDbClient';
import { coverCandidate, stepPhotoCount, stepPhotoPlan } from '@/features/import/coverPhoto';
import { downloadCoverPhoto } from '@/features/import/coverPhotoClient';
import { ImportFilesSection } from '@/features/import/components/ImportFilesSection';
import { ImportMealSection } from '@/features/import/components/ImportMealSection';
import { ImportLinkStep } from '@/features/import/components/ImportLinkStep';
import { ImportQuestionsStep } from '@/features/import/components/ImportQuestionsStep';
import { translatableTexts } from '@/features/import/translateValues';
import { ImportSourcePanel } from '@/features/import/components/ImportSourcePanel';
import type { DraftRecipe } from '@/features/import/draft';
import {
  pickDocument,
  pickRecipeExport,
  scanToFile,
  type DocumentError,
  type PickedDocument,
} from '@/features/import/filePrep';
import { enrichWithAi } from '@/features/import/ai/aiClient';
import { enrichCatalog } from '@/features/import/enrichCatalog';
import { aiFilledFields, aiSuggestions, mergeEnrichment } from '@/features/import/enrichMerge';
import type { SuggestibleField } from '@/features/suggestions/candidates';
import { mealToDraft, summaryOf, type Meal } from '@/features/import/mealDb';
import { ImportAppsSection } from '@/features/import/components/ImportAppsSection';
import type { ExportRead } from '@/features/import/otherApps';
import { mapDraft, type Catalog, type MappedDraft } from '@/features/import/mapDraft';
import { findUrl, importFromUrl, type UrlImportError } from '@/features/import/urlImport';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { toFormValues, type RecipeFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import { usePhotoPicker } from '@/features/photos/usePhotoPicker';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';
import { deletePhotoFiles, importPhoto, resolvePhotoUri, type StoredPhoto } from '@/lib/photoFiles';
import { documentFromFile } from '@/features/import/filePrep';
import { onPendingShare, takePendingShare, type SharedItem } from '@/features/import/shared';

const NO_SCANS: StoredPhoto[] = [];

type Stage =
  | {
      step: 'link';
      loading: boolean;
      error: UrlImportError | AiError | null;
      /** Visible text of a page that loaded but had no recipe data: input for the AI reader. */
      pageText: string | null;
    }
  | {
      step: 'questions';
      draft: DraftRecipe;
      catalog: Catalog;
      mapped: MappedDraft;
      aiFields: SuggestibleField[];
    }
  | {
      step: 'review';
      draft: DraftRecipe;
      mapped: MappedDraft;
      values: RecipeFormValues;
      /** Fields the AI filled in: shown as unconfirmed suggestions. */
      aiFields: SuggestibleField[];
    };

/** Website import: link, then the open questions, then the normal form to check and save. */
export default function ImportRecipeScreen() {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const db = useDb();
  const mutate = useDbMutation();
  const { email } = useAccount();
  const { aiOnImport } = usePreferences();
  const [useCover, setUseCover] = useState(false);
  const [useStepPhotos, setUseStepPhotos] = useState(false);
  const [translation, setTranslation] = useState<{
    status: 'idle' | 'busy' | 'done';
    error: AiError | null;
  }>({ status: 'idle', error: null });
  const [pages, setPages] = useState<StoredPhoto[]>([]);
  const [document, setDocument] = useState<PickedDocument | null>(null);
  const [fileProblem, setFileProblem] = useState<DocumentError | null>(null);
  const [meals, setMeals] = useState<Meal[] | null>(null);
  const [mealState, setMealState] = useState<{ loading: boolean; error: AiError | null }>({
    loading: false,
    error: null,
  });
  const [keepScans, setKeepScans] = useState(true);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  /** Set once the recipe is saved: the scans then belong to it or were dropped on purpose. */
  const savedRef = useRef(false);
  const pagesRef = useRef<StoredPhoto[]>([]);
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);
  // Scans taken here live in app storage; leaving without saving removes them again.
  useEffect(
    () => () => {
      if (!savedRef.current) deletePhotoFiles(pagesRef.current.map((page) => page.path));
    },
    [],
  );
  const picker = usePhotoPicker((stored) => {
    const room = MAX_FILES - pagesRef.current.length;
    deletePhotoFiles(stored.slice(room).map((page) => page.path));
    setFileProblem(null);
    setPages([...pagesRef.current, ...stored.slice(0, room)]);
  });
  /** Changes when the review values are replaced, so the form starts again from them. */
  const [formVersion, setFormVersion] = useState(0);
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

  const findMeals = async (query: string) => {
    setMealState({ loading: true, error: null });
    const result = await searchMeals(query);
    if (!result.ok) {
      setMeals(null);
      setMealState({ loading: false, error: result.error });
      return;
    }
    setMeals(result.meals);
    setMealState({ loading: false, error: null });
  };

  const pickMeal = async (id: string) => {
    const meal = meals?.find((item) => item.idMeal === id);
    const mapped = meal ? mealToDraft(meal) : null;
    if (!meal || !mapped) {
      setMealState({ loading: false, error: 'ai_invalid' });
      return;
    }
    // TheMealDB is the source; the AI only fills what it leaves empty (themes, history, times).
    // The setting can switch this off: the plain recipe then goes on, and the recipe menu can
    // fill the gaps later.
    if (!aiOnImport) {
      proceed(mapped);
      return;
    }
    setMealState({ loading: true, error: null });
    const result = await enrichWithAi({
      title: mapped.title.value,
      area: meal.strArea?.trim() || null,
      category: meal.strCategory?.trim() || null,
      tags: mapped.tags,
      ingredients: mapped.ingredients.map((row) => row.name).slice(0, 80),
      instructions: mapped.steps
        .map((step) => step.text)
        .join(' ')
        .slice(0, 3000),
      uiLanguage: language,
      catalog: enrichCatalog(db, language),
    });
    setMealState({ loading: false, error: null });
    // A failed enrichment never blocks the import: the plain database recipe goes on.
    if (result.ok) {
      const merged = mergeEnrichment(mapped, result.data);
      proceed(merged, aiFilledFields(mapped, merged));
    } else {
      proceed(mapped);
    }
  };

  const readFiles = async () => {
    setStage({ step: 'link', loading: true, error: null, pageText: null });
    let files;
    try {
      files = document ? [document.file] : await Promise.all(pages.map((p) => scanToFile(p.path)));
    } catch {
      setFileProblem('unreadable');
      setStage({ step: 'link', loading: false, error: null, pageText: null });
      return;
    }
    const result = await readFilesWithAi({ files, uiLanguage: language });
    if (!result.ok) {
      setStage({ step: 'link', loading: false, error: result.error, pageText: null });
      return;
    }
    proceed(result.envelope.draft);
  };

  const [fromApps, setFromApps] = useState<ExportRead | null>(null);
  const [appsProblem, setAppsProblem] = useState<'unreadable' | null>(null);
  const [appsBusy, setAppsBusy] = useState(false);
  const chooseAppExport = async () => {
    setAppsBusy(true);
    setAppsProblem(null);
    const result = await pickRecipeExport();
    setAppsBusy(false);
    if (!result) return;
    if ('error' in result) {
      setFromApps(null);
      setAppsProblem(result.error);
    } else if (result.drafts.length === 1 && result.drafts[0]) {
      proceed(result.drafts[0]);
    } else {
      setFromApps(result);
    }
  };

  const choosePdfOrWord = async () => {
    setFileProblem(null);
    const picked = await pickDocument();
    if (!picked) return;
    if ('error' in picked) setFileProblem(picked.error);
    else setDocument(picked);
  };

  const removePage = (index: number) => {
    const page = pages[index];
    if (page) deletePhotoFiles([page.path]);
    setPages(pages.filter((_, i) => i !== index));
  };

  const movePage = (index: number, by: -1 | 1) => {
    const next = [...pages];
    const other = index + by;
    const a = next[index];
    const b = next[other];
    if (!a || !b) return;
    next[index] = b;
    next[other] = a;
    setPages(next);
  };

  const translateReview = async () => {
    if (stage.step !== 'review') return;
    const { texts, apply } = translatableTexts(stage.values);
    if (texts.length === 0) return;
    setTranslation({ status: 'busy', error: null });
    const result = await translateWithAi({ texts, to: language });
    if (!result.ok) {
      setTranslation({ status: 'idle', error: result.error });
      return;
    }
    setStage({ ...stage, values: apply(result.texts) });
    setFormVersion((version) => version + 1);
    setTranslation({ status: 'done', error: null });
  };

  const proceed = (draft: DraftRecipe, aiFields: SuggestibleField[] = []) => {
    setTranslation({ status: 'idle', error: null });
    setUseCover(false);
    setUseStepPhotos(false);
    const catalog: Catalog = {
      ingredients: listIngredients(db),
      terms: listTerms(db),
      places: listPlaces(db),
      themes: listThemes(db),
    };
    const mapped = mapDraft(draft, catalog);
    if (questionsToAsk(mapped.questions).length > 0) {
      setStage({ step: 'questions', draft, catalog, mapped, aiFields });
    } else {
      const input = applyAnswers(mapped, emptyAnswers(mapped.questions));
      setStage({
        step: 'review',
        draft,
        mapped,
        values: toFormValues(input, language),
        aiFields,
      });
    }
  };

  /** Something another app shared into Ricettario (F60). Nothing is sent to the AI until the user taps. */
  const handleShared = async (item: SharedItem) => {
    if (item.kind === 'link') {
      await read(item.url);
    } else if (item.kind === 'draft') {
      proceed(item.draft);
    } else if (item.kind === 'mealSearch') {
      await findMeals(item.query);
    } else if (item.kind === 'text') {
      setStage({ step: 'link', loading: false, error: null, pageText: item.text });
    } else if (item.kind === 'document') {
      const picked = await documentFromFile(item.path, item.name, item.mimeType);
      setFileProblem('error' in picked ? picked.error : null);
      if (!('error' in picked)) setDocument(picked);
    } else {
      try {
        const stored = await Promise.all(item.paths.map((path) => importPhoto(path)));
        const room = MAX_FILES - pagesRef.current.length;
        deletePhotoFiles(stored.slice(room).map((page) => page.path));
        setFileProblem(null);
        setPages([...pagesRef.current, ...stored.slice(0, room)]);
      } catch {
        setFileProblem('unreadable');
      }
    }
  };
  const sharedHandler = useRef(handleShared);
  useEffect(() => {
    sharedHandler.current = handleShared;
  });
  useEffect(() => {
    const take = () => {
      const item = takePendingShare();
      if (item) void sharedHandler.current(item);
    };
    take();
    return onPendingShare(take);
  }, []);

  // Once translated, the text is in the app's language, whatever the page was written in.
  const draftLanguage =
    stage.step === 'review' && translation.status !== 'done' ? stage.draft.language : 'other';
  const cover = stage.step === 'review' ? coverCandidate(stage.draft) : null;
  const stepPhotos = stage.step === 'review' ? stepPhotoCount(stage.draft) : 0;
  const reviewedDraft = stage.step === 'review' ? stage.draft : null;
  const scans = stage.step === 'review' && !document ? pages : NO_SCANS;
  const onSubmit = useCallback(
    async (input: RecipeInput) => {
      const languageOriginal = draftLanguage === 'other' ? language : draftLanguage;
      const id = mutate((tx) => createRecipe(tx, input, { languageOriginal }));
      if (scans.length > 0) {
        savedRef.current = true;
        if (keepScans) {
          const attribution = {
            source: 'import' as const,
            license: null,
            licenseUrl: null,
            author: null,
            sourceUrl: null,
          };
          mutate((tx) =>
            addRecipePhotos(
              tx,
              id,
              scans.map((scan) => ({ ...scan, attribution })),
            ),
          );
        } else {
          deletePhotoFiles(scans.map((scan) => scan.path));
        }
      }
      if (cover && useCover) {
        try {
          const stored = await downloadCoverPhoto(cover.url, cover.attribution);
          mutate((tx) => addRecipePhotos(tx, id, [stored]));
        } catch {
          // Offline or refused: the recipe is saved without the photo.
        }
      }
      if (reviewedDraft && useStepPhotos) {
        const plan = stepPhotoPlan(
          reviewedDraft,
          getStepsWithPhotos(db, id).map((step) => ({ id: step.id, text: step.text })),
        );
        for (const item of plan) {
          try {
            const stored = await downloadCoverPhoto(item.url, item.attribution);
            mutate((tx) => addStepPhotos(tx, item.stepId, [stored]));
          } catch {
            // Offline or refused: this step stays without its photo.
          }
        }
      }
      router.replace({ pathname: '/recipe/[id]', params: { id } });
    },
    [
      mutate,
      db,
      language,
      draftLanguage,
      cover,
      useCover,
      reviewedDraft,
      useStepPhotos,
      scans,
      keepScans,
    ],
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
        footer={
          <>
            <ImportMealSection
              loading={mealState.loading}
              signedIn={email !== null}
              results={meals?.map(summaryOf) ?? null}
              error={mealState.error}
              onSearch={(query) => void findMeals(query)}
              onPick={(id) => void pickMeal(id)}
              onOpenSettings={() => router.push('/settings')}
            />
            <ImportAppsSection
              drafts={fromApps?.drafts ?? null}
              skipped={fromApps?.skipped ?? 0}
              problem={appsProblem}
              busy={appsBusy}
              onPickFile={() => void chooseAppExport()}
              onPick={(index) => {
                const draft = fromApps?.drafts[index];
                if (draft) proceed(draft);
              }}
            />
            <Button
              mode="outlined"
              icon="camera-iris"
              onPress={() => router.push('/recipe/recognize')}
              testID="import-recognize"
            >
              {t('recognize.entry')}
            </Button>
            <ImportFilesSection
              pages={pages}
              documentName={document?.name ?? null}
              busy={picker.importing > 0}
              loading={stage.loading}
              signedIn={email !== null}
              problem={fileProblem ?? picker.error}
              onCamera={() => void picker.fromCamera()}
              onGallery={() => void picker.fromGallery()}
              onPickDocument={() => void choosePdfOrWord()}
              onMovePage={movePage}
              onRemovePage={removePage}
              onClearDocument={() => setDocument(null)}
              onRead={() => void readFiles()}
              onOpenSettings={() => router.push('/settings')}
            />
          </>
        }
      />
    );
  }
  if (stage.step === 'questions') {
    const { draft, catalog, mapped, aiFields } = stage;
    const done = (answers: ImportAnswers) =>
      setStage({
        step: 'review',
        draft,
        mapped,
        aiFields,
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
    <>
      <RecipeForm
        key={formVersion}
        initialValues={stage.values}
        initialSuggested={aiSuggestions(stage.values, stage.aiFields)}
        onSubmit={onSubmit}
        unsaved
        header={
          <ImportSourcePanel
            draft={stage.draft}
            unplaced={stage.mapped.unplaced}
            cover={cover}
            useCover={useCover}
            onUseCoverChange={setUseCover}
            stepPhotos={stepPhotos}
            useStepPhotos={useStepPhotos}
            onUseStepPhotosChange={setUseStepPhotos}
            scans={scans}
            keepScans={keepScans}
            onKeepScansChange={setKeepScans}
            onOpenScan={setViewerIndex}
            translate={
              stage.draft.language === language
                ? null
                : {
                    language,
                    status: translation.status,
                    error: translation.error,
                    onTranslate: () => void translateReview(),
                  }
            }
          />
        }
      />
      <PhotoViewer
        photos={scans.map((scan) => ({ key: scan.path, uri: resolvePhotoUri(scan.path) }))}
        index={viewerIndex}
        onClose={() => setViewerIndex(null)}
      />
    </>
  );
}
