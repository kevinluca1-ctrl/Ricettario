import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useAccount } from '@/features/account/useAccount';
import { useAiAccess } from '@/features/account/useAiAccess';
import { useCatalogQuery, useDb, useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { listBatch } from '@/db/repositories/batch';
import { listDishes, listHabitRows } from '@/db/repositories/dishes';
import { listIngredients, localizedName } from '@/db/repositories/ingredients';
import { PhotoViewer } from '@/features/photos/PhotoViewer';
import { addRecipePhotos, addStepPhotos } from '@/db/repositories/photos';
import { getStepsWithPhotos } from '@/db/repositories/steps';
import { createRecipe, getRecipe } from '@/db/repositories/recipes';
import {
  applyAnswers,
  emptyAnswers,
  questionsToAsk,
  type ImportAnswers,
} from '@/features/import/applyAnswers';
import {
  composeWithAi,
  dictateRecipeWithAi,
  enrichWithAi,
  readFilesWithAi,
  readWithAi,
  translateWithAi,
  type AiError,
} from '@/features/import/ai/aiClient';
import { MAX_FILES } from '@/features/import/ai/extract';
import { searchMeals } from '@/features/import/ai/mealDbClient';
import {
  coverCandidate,
  photoCount,
  stepPhotoPlan,
  stepPictures,
} from '@/features/import/coverPhoto';
import { StepPhotoProgress } from '@/features/import/components/StepPhotoProgress';
import { downloadCoverPhoto, loadStepPhotos } from '@/features/import/coverPhotoClient';
import {
  ImportFilesSection,
  type FilesProblem,
} from '@/features/import/components/ImportFilesSection';
import { ImportMealSection } from '@/features/import/components/ImportMealSection';
import { ImportLinkSection } from '@/features/import/components/ImportLinkSection';
import { ImportQuestionsStep } from '@/features/import/components/ImportQuestionsStep';
import { translatableTexts } from '@/features/import/translateValues';
import { ImportSourcePanel } from '@/features/import/components/ImportSourcePanel';
import type { DraftRecipe } from '@/features/import/draft';
import {
  pickDocument,
  pickRecipeExport,
  scanToFile,
  type PickedDocument,
} from '@/features/import/filePrep';
import {
  composedToDraft,
  composeRequestFor,
  coreTemperatureWarnings,
  type ComposeWishes,
} from '@/features/import/composed';
import { AiDraftPanel } from '@/features/import/components/AiDraftPanel';
import { DictatedReview } from '@/features/dictation/components/DictatedReview';
import { DictateSection } from '@/features/dictation/components/DictateSection';
import {
  dictatedDraft,
  NO_TITLE,
  recipePieces,
  type Piece,
} from '@/features/dictation/recipePieces';
import type { DictatedRecipe } from '@/features/import/ai/dictateRecipe';
import { DraftSection } from '@/features/import/components/DraftSection';
import { useGuideFact } from '@/features/guide/store';
import { ImportTargetCard } from '@/features/import/components/ImportTargetCard';
import {
  targetFrom,
  targetParams,
  variantLink,
  type ImportTarget,
  type TargetParams,
} from '@/features/import/target';
import { setPendingTranslation, textsFromSource } from '@/features/translation/sourceTexts';
import { StartStep, type StartMethod } from '@/features/import/components/StartStep';
import { checkProfile } from '@/features/diets/profileConflicts';
import { DietConsentDialog } from '@/features/diets/DietConsentDialog';
import { NO_DIET, type DietWords } from '@/features/diets/dietWords';
import { useDietConsent } from '@/features/diets/useDietConsent';
import { SUGGESTIBLE_FIELDS } from '@/features/suggestions/candidates';
import { composeCatalog, enrichCatalog, loadCatalog } from '@/features/import/enrichCatalog';
import { aiFilledFields, aiSuggestions, mergeEnrichment } from '@/features/import/enrichMerge';
import type { SuggestibleField } from '@/features/suggestions/candidates';
import type { SuggestedBy } from '@/features/suggestions/useFormSuggestions';
import { mealToDraft, summaryOf, type Meal } from '@/features/import/mealDb';
import { ImportAppsSection } from '@/features/import/components/ImportAppsSection';
import type { ExportRead } from '@/features/import/otherApps';
import { mapDraft, type Catalog, type MappedDraft } from '@/features/import/mapDraft';
import { findUrl, importFromUrl, type UrlImportError } from '@/features/import/urlImport';
import { placeOf, type Place } from '@/features/batch/batch';
import { DraftBanner } from '@/features/drafts/components/DraftBanner';
import { DraftCards } from '@/features/drafts/components/DraftCards';
import { resumeForm, type SourceWork } from '@/features/drafts/draftPayload';
import { useDraft } from '@/features/drafts/useDraft';
import { RecipeForm, type FormDraft } from '@/features/recipes/components/RecipeForm';
import { toFormValues, type RecipeFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import { usualServings } from '@/features/suggestions/archiveHabits';
import { normalizeName } from '@/features/suggestions/match';
import { usePhotoPicker } from '@/features/photos/usePhotoPicker';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';
import { ingredientNames } from '@/features/recipes/fillWithAi';
import { ingredientGlossary } from '@/features/translation/recipeTexts';
import { isLanguage, type Language } from '@/i18n/languages';
import { newId } from '@/lib/id';
import {
  deletePhotoFiles,
  importPhoto,
  photoFileExists,
  resolvePhotoUri,
  type StoredPhoto,
} from '@/lib/photoFiles';
import { documentFromFile } from '@/features/import/filePrep';
import { onPendingShare, takePendingShare, type SharedItem } from '@/features/import/shared';

const NO_SCANS: StoredPhoto[] = [];
const SCANNED = {
  source: 'import' as const,
  license: null,
  licenseUrl: null,
  author: null,
  sourceUrl: null,
};

type Stage =
  | {
      step: 'link';
      loading: boolean;
      error: UrlImportError | AiError | null;
      /** Visible text of a page that loaded but had no recipe data: input for the AI reader. */
      pageText: string | null;
    }
  | {
      /** A spoken recipe: what was said, and what the AI added to approve. */
      step: 'dictated';
      recipe: DictatedRecipe;
      pieces: readonly Piece[];
    }
  | {
      step: 'questions';
      draft: DraftRecipe;
      catalog: Catalog;
      mapped: MappedDraft;
      aiFields: readonly SuggestibleField[];
    }
  | {
      step: 'review';
      draft: DraftRecipe;
      mapped: MappedDraft;
      values: RecipeFormValues;
      aiFields: readonly SuggestibleField[];
      /** Fields the AI filled in: marked until the user changes them. */
      suggested: SuggestedBy;
    };

const START: Stage = { step: 'link', loading: false, error: null, pageText: null };

/** What the source gave, with the app's own foods, terms and places. */
function mapFor(draft: DraftRecipe, catalog: Catalog, aiFields: readonly SuggestibleField[]) {
  const mapped = mapDraft(draft, catalog);
  // Servings the AI added are a suggestion in the form, not a question before it.
  if (aiFields.includes('servings')) {
    mapped.questions = mapped.questions.filter((question) => question.kind !== 'servings');
  }
  return mapped;
}

const suggestedIn = (values: RecipeFormValues, aiFields: readonly SuggestibleField[]) =>
  aiSuggestions(values, [...aiFields, 'origins']);

type PhotoLoad = { total: number; loaded: number; failed: number };

/** Everything of an AI draft is a suggestion, except the name the user gave it. */
const DRAFT_FIELDS = SUGGESTIBLE_FIELDS.filter((field) => field !== 'title');

/**
 * The way to every new recipe, variant and imported translation (docs/adr/0015, 0028): the start
 * with all sources, then the questions a source left open, then the normal form to check and save.
 * A translation goes on to the translation screen instead.
 */
export default function ImportRecipeScreen() {
  // The next of several recipes has the same address and starts from its own draft.
  const { draft } = useLocalSearchParams<{ draft?: string }>();
  return <ImportRecipe key={draft ?? ''} />;
}

function ImportRecipe() {
  const { t } = useTranslation('recipes');
  const { language } = useLanguage();
  const db = useDb();
  const mutate = useDbMutation();
  const { email } = useAccount();
  const { blocked } = useAiAccess();
  const { aiOnImport } = usePreferences();
  // Discover opens this screen with a dish of the library or only a name; the search with a way.
  const params = useLocalSearchParams<
    { dish?: string; title?: string; start?: StartMethod; draft?: string } & TargetParams
  >();
  // Everything a source gave and the user did with it stays until it is saved (docs/adr/0037).
  const [draftId] = useState(() => params.draft ?? newId());
  const work = useDraft({ id: draftId, kind: 'import' });
  const kept = work.start?.payload;
  /** Set for one of several recipes collected at once (docs/adr/0041). */
  const place = useDbQuery(useCallback((base) => placeOf(listBatch(base), draftId), [draftId]));
  const source = kept?.source;
  const [useCover, setUseCover] = useState(source?.useCover ?? false);
  const [useStepPhotos, setUseStepPhotos] = useState(source?.useStepPhotos ?? false);
  const [photoLoad, setPhotoLoad] = useState<PhotoLoad | null>(null);
  /** The form hands over its recipe again whenever this screen draws anew: save it once. */
  const savedId = useRef<string | null>(null);
  /** Its place when it was saved: it has none any more afterwards. */
  const savedAt = useRef<Place | null>(null);
  /** Ends the loading of step photos early; the recipe itself is saved already. */
  const stopPhotos = useRef<() => void>(() => undefined);
  const [translation, setTranslation] = useState<{
    status: 'idle' | 'busy' | 'done';
    error: AiError | null;
  }>({ status: source?.translated ? 'done' : 'idle', error: null });
  const [pages, setPages] = useState<StoredPhoto[]>(
    () => source?.pages.filter((page) => photoFileExists(page.path)) ?? [],
  );
  const [document, setDocument] = useState<PickedDocument | null>(null);
  const [fileProblem, setFileProblem] = useState<FilesProblem | null>(null);
  const [target, setTargetState] = useState<ImportTarget>(() =>
    targetFrom(kept?.target ?? params, (id) => getRecipe(db, id) !== null),
  );
  const [sameLanguage, setSameLanguage] = useState(false);
  const dishes = useCatalogQuery('dishes', listDishes);
  const titleOf = (id: string) => getRecipe(db, id)?.recipe.title ?? '';
  const [name, setName] = useState(() => {
    if (source) return source.name;
    const dish = dishes.find((row) => row.id === params.dish);
    if (dish) return localizedName(dish.names, language);
    // A variant is the same dish: the AI and the search start from its name.
    return params.title ?? (target.kind === 'variant' ? titleOf(target.of) : '');
  });
  const [open, setOpen] = useState<StartMethod | null>(() => {
    if (source?.spoken.trim()) return 'dictate';
    if (source?.link) return 'link';
    return source?.pages.length ? 'files' : (params.start ?? null);
  });
  /** The library dish behind the name, for its English name and its known facts. */
  const dish = dishes.find((row) =>
    [...Object.values(row.names), ...row.aliases].some(
      (known) => known && normalizeName(known) === normalizeName(name),
    ),
  );
  const mealQuery = dish?.names.en ?? name.trim();
  const diet = useDietConsent();
  const { profile } = diet;
  const [wishes, setWishes] = useState<ComposeWishes>(() => ({
    servings: usualServings(listHabitRows(db)) ?? 4,
    maxMinutes: null,
    wish: '',
    useProfile: true,
  }));
  const [writing, setWriting] = useState<{ busy: boolean; error: AiError | null }>({
    busy: false,
    error: null,
  });
  /** Counts the requests, so an answer that was cancelled is ignored. */
  const writingId = useRef(0);
  const [spoken, setSpoken] = useState(source?.spoken ?? '');
  /** Of one of several recipes collected at once. */
  const link = source?.link ?? '';
  const [meals, setMeals] = useState<Meal[] | null>(null);
  const [mealState, setMealState] = useState<{ loading: boolean; error: AiError | null }>({
    loading: false,
    error: null,
  });
  const [keepScans, setKeepScans] = useState(source?.keepScans ?? true);
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const pagesRef = useRef<StoredPhoto[]>(pages);
  useEffect(() => {
    pagesRef.current = pages;
  }, [pages]);
  // Scans live in app storage as long as the draft does.
  const addPages = (stored: readonly StoredPhoto[]) => {
    const room = MAX_FILES - pagesRef.current.length;
    deletePhotoFiles(stored.slice(room).map((page) => page.path));
    const taken = stored.slice(0, room);
    work.addFiles(taken.map((page) => page.path));
    setFileProblem(stored.length > room ? 'too_many' : null);
    setPages([...pagesRef.current, ...taken]);
  };
  const picker = usePhotoPicker(addPages, { limit: Math.max(1, MAX_FILES - pages.length) });
  /** Changes when the review values are replaced, so the form starts again from them. */
  const [formVersion, setFormVersion] = useState(0);
  const formValues = (input: ReturnType<typeof applyAnswers>): RecipeFormValues => {
    const values = toFormValues(input, language);
    // A title that was neither said nor taken is for the user to type.
    return values.title === NO_TITLE ? { ...values, title: name.trim() } : values;
  };
  /** The questions a recipe from a source leaves open, or the form when there are none. */
  const stageFor = (draft: DraftRecipe, aiFields: readonly SuggestibleField[]): Stage => {
    const catalog = loadCatalog(db);
    const mapped = mapFor(draft, catalog, aiFields);
    if (questionsToAsk(mapped.questions).length > 0) {
      return { step: 'questions', draft, catalog, mapped, aiFields };
    }
    const values = formValues(applyAnswers(mapped, emptyAnswers(mapped.questions)));
    const suggested = suggestedIn(values, aiFields);
    return { step: 'review', draft, mapped, values, aiFields, suggested };
  };
  const [stage, setStage] = useState<Stage>(() => {
    if (!source?.recipe) return START;
    const { recipe: draft, aiFields } = source;
    if (!kept?.form) return stageFor(draft, aiFields);
    return {
      step: 'review',
      draft,
      mapped: mapFor(draft, loadCatalog(db), aiFields),
      values: resumeForm(kept.form, toFormValues(null, language)),
      aiFields,
      suggested: kept.form.suggested,
    };
  });

  const [emptyForm] = useState(() => toFormValues(null, language));
  /** What the form holds now, for the draft and for a translation on the way. */
  const formWork = useRef<{ values: RecipeFormValues; suggested: SuggestedBy } | null>(null);
  const sourceWork = useMemo<SourceWork>(
    () => ({
      name,
      spoken,
      pages,
      keepScans,
      useCover,
      useStepPhotos,
      translated: translation.status === 'done',
      link,
      recipe: 'draft' in stage ? stage.draft : null,
      aiFields: 'draft' in stage ? [...stage.aiFields] : [],
      questions: stage.step === 'questions' ? questionsToAsk(stage.mapped.questions).length : 0,
    }),
    [name, spoken, pages, link, keepScans, useCover, useStepPhotos, translation.status, stage],
  );
  const inForm = stage.step === 'review';
  const keepWork = useCallback(() => {
    const { recipe } = sourceWork;
    const nothing = sourceWork.pages.length === 0 && !sourceWork.spoken.trim() && !sourceWork.link;
    if (!recipe && nothing) {
      work.keep(null);
      return;
    }
    const form = inForm ? formWork.current : null;
    const found = recipe && recipe.title.value !== NO_TITLE ? recipe.title.value : null;
    work.keep({
      title: form?.values.title ?? found ?? sourceWork.name,
      payload: {
        source: sourceWork,
        target: targetParams(target),
        ...(form ? { form: { ...form, base: emptyForm } } : {}),
      },
    });
  }, [emptyForm, inForm, sourceWork, target, work]);
  useEffect(keepWork, [keepWork]);
  const formDraft = useMemo<FormDraft>(
    () => ({
      // One of several was read by the app: nobody has worked on it before.
      keptAt: place && !kept?.form ? null : (work.start?.at ?? null),
      keep: (values, suggested) => {
        formWork.current = { values, suggested };
        keepWork();
      },
      addFiles: work.addFiles,
      discard: work.discard,
    }),
    [keepWork, kept, place, work],
  );

  const setTarget = (next: ImportTarget) => {
    setSameLanguage(false);
    setTargetState(next);
    if (next.kind === 'variant' && name.trim() === '') setName(titleOf(next.of));
    // What was open may not be offered for a translation.
    if (next.kind === 'translation' && (open === 'draft' || open === 'find')) setOpen(null);
  };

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
    // TheMealDB is the source; the AI only fills what it leaves empty (tags, history, times).
    // The setting can switch this off: the plain recipe then goes on, and the recipe menu can
    // fill the gaps later.
    if (!aiOnImport || blocked !== null) {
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

  /** The whole recipe from the AI; cancelling only means that the answer is not used. */
  const writeDraft = async (words: DietWords) => {
    const id = ++writingId.current;
    const title = name.trim();
    setWriting({ busy: true, error: null });
    const result = await composeWithAi(
      composeRequestFor({
        name: title,
        wishes,
        profile: words,
        language,
        catalog: composeCatalog(db, language),
      }),
    );
    if (id !== writingId.current) return;
    setWriting({ busy: false, error: result.ok ? null : result.error });
    if (!result.ok) return;
    const draft = composedToDraft(result.data, {
      title,
      servings: wishes.servings,
      language,
      sourceName: t('import.ai.sourceName'),
    });
    proceed(draft, DRAFT_FIELDS);
  };

  /** The spoken recipe in order; every value is checked against the words before it is shown. */
  const readSpoken = async () => {
    const id = ++writingId.current;
    const transcript = spoken.trim();
    setWriting({ busy: true, error: null });
    const result = await dictateRecipeWithAi({
      transcript,
      uiLanguage: language,
      catalog: composeCatalog(db, language),
    });
    if (id !== writingId.current) return;
    setWriting({ busy: false, error: result.ok ? null : result.error });
    if (!result.ok) return;
    setStage({
      step: 'dictated',
      recipe: result.data,
      pieces: recipePieces(result.data, transcript),
    });
  };

  useGuideFact('start', stage.step === 'questions' ? 'questions' : open);

  const openMethod = (method: StartMethod | null) => {
    setOpen(method);
    if (stage.step === 'link' && stage.error) setStage({ ...stage, error: null });
    if (writing.error) setWriting({ busy: false, error: null });
    // The name is known, so the search runs without another tap.
    if (method === 'find' && email !== null && mealQuery.length >= 2) void findMeals(mealQuery);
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
    // What was corrected in the form before counts as well.
    const now = formWork.current ?? stage;
    const { texts, apply } = translatableTexts(now.values);
    if (texts.length === 0) return;
    setTranslation({ status: 'busy', error: null });
    const glossary = ingredientGlossary(
      ingredientNames(now.values),
      new Map(listIngredients(db).map((food) => [food.id, food])),
      stage.draft.language,
      language,
    );
    const result = await translateWithAi({
      texts,
      to: language,
      ...(glossary.length > 0 ? { glossary } : {}),
    });
    if (!result.ok) {
      setTranslation({ status: 'idle', error: result.error });
      return;
    }
    const { suggested } = formWork.current ?? stage;
    setStage({ ...stage, values: apply(result.texts), suggested });
    setFormVersion((version) => version + 1);
    setTranslation({ status: 'done', error: null });
  };

  /** The source is the same recipe in another language: its words go beside the original's. */
  const toTranslation = (draft: DraftRecipe, of: string, wanted: Language) => {
    const detail = getRecipe(db, of);
    if (!detail) return;
    setStage({ step: 'link', loading: false, error: null, pageText: null });
    if (draft.language === detail.recipe.languageOriginal) {
      setSameLanguage(true);
      return;
    }
    // The source knows best which language it is written in.
    const to = isLanguage(draft.language) ? draft.language : wanted;
    const mapped = mapDraft(draft, loadCatalog(db));
    const input = applyAnswers(mapped, emptyAnswers(mapped.questions));
    setPendingTranslation({ recipeId: of, to, texts: textsFromSource(detail, input) });
    // From here on it is a draft of the translation.
    mutate(work.removeIn);
    work.finish();
    router.replace({ pathname: '/recipe/[id]/translate', params: { id: of, to } });
  };

  const proceed = (draft: DraftRecipe, aiFields: readonly SuggestibleField[] = []) => {
    if (target.kind === 'translation') {
      toTranslation(draft, target.of, target.to);
      return;
    }
    setTranslation({ status: 'idle', error: null });
    setUseCover(false);
    setUseStepPhotos(false);
    setStage(stageFor(draft, aiFields));
  };

  /** Something another app shared into Ricettario (F60). Nothing is sent to the AI until the user taps. */
  const handleShared = async (item: SharedItem) => {
    if (item.kind === 'link' || item.kind === 'text') setOpen('link');
    if (item.kind === 'document' || item.kind === 'photos') setOpen('files');
    if (item.kind === 'link') {
      await read(item.url);
    } else if (item.kind === 'draft') {
      proceed(item.draft);
    } else if (item.kind === 'mealSearch') {
      setName(item.query);
      setOpen('find');
      await findMeals(item.query);
    } else if (item.kind === 'text') {
      setStage({ step: 'link', loading: false, error: null, pageText: item.text });
    } else if (item.kind === 'document') {
      const picked = await documentFromFile(item.path, item.name, item.mimeType);
      setFileProblem('error' in picked ? picked.error : null);
      if (!('error' in picked)) setDocument(picked);
    } else {
      try {
        addPages(await Promise.all(item.paths.map((path) => importPhoto(path))));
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
  const stepPhotos = stage.step === 'review' ? stepPictures(stage.draft) : [];
  const reviewed = stage.step === 'review' ? stage : null;
  const scans = stage.step === 'review' && !document ? pages : NO_SCANS;
  const goOn = useCallback((id: string) => {
    const at = savedAt.current;
    if (!at) router.replace({ pathname: '/recipe/[id]', params: { id } });
    else if (at.next) router.replace({ pathname: '/recipe/import', params: { draft: at.next } });
    // Back to the list, which says what is left.
    else if (router.canGoBack()) router.back();
    else router.replace('/recipe/batch');
  }, []);
  const onSubmit = useCallback(
    async (input: RecipeInput) => {
      if (savedId.current) return;
      const languageOriginal = draftLanguage === 'other' ? language : draftLanguage;
      const id = mutate((db) =>
        db.transaction((tx) => {
          const created = createRecipe(tx, input, { languageOriginal, ...variantLink(target) });
          const kept = keepScans ? scans : NO_SCANS;
          addRecipePhotos(
            tx,
            created,
            kept.map((scan) => ({ ...scan, attribution: SCANNED })),
          );
          work.removeIn(tx);
          return created;
        }),
      );
      savedId.current = id;
      savedAt.current = place;
      // Scans that were not wanted go with the draft.
      work.finish();
      if (cover && useCover) {
        try {
          const stored = await downloadCoverPhoto(cover.url, cover.attribution);
          mutate((tx) => addRecipePhotos(tx, id, [stored]));
        } catch {
          // Offline or refused: the recipe is saved without the photo.
        }
      }
      if (reviewed && useStepPhotos) {
        const plan = stepPhotoPlan(
          reviewed.draft,
          getStepsWithPhotos(db, id).map((step) => ({ id: step.id, text: step.text })),
          reviewed.values.steps.map((step) => step.text),
        );
        const total = plan.reduce((sum, item) => sum + photoCount(item.pictures), 0);
        if (total > 0) {
          let stopped = false;
          const stop = new Promise<null>((resolve) => {
            stopPhotos.current = () => {
              stopped = true;
              resolve(null);
            };
          });
          setPhotoLoad({ total, loaded: 0, failed: 0 });
          const loading = loadStepPhotos(
            plan,
            (stepId, photos) => mutate((tx) => addStepPhotos(tx, stepId, photos)),
            {
              stopped: () => stopped,
              onLoaded: (count) =>
                setPhotoLoad((load) => load && { ...load, loaded: load.loaded + count }),
            },
          );
          const result = await Promise.race([loading, stop]);
          if (result && result.failed > 0) {
            // The user reads how many are missing, then goes on to the recipe.
            setPhotoLoad({ total, loaded: total, failed: result.failed });
            return;
          }
        }
      }
      goOn(id);
    },
    [
      goOn,
      place,
      mutate,
      db,
      target,
      language,
      draftLanguage,
      cover,
      useCover,
      reviewed,
      useStepPhotos,
      scans,
      keepScans,
      work,
    ],
  );

  if (stage.step === 'dictated') {
    const { recipe, pieces } = stage;
    const draftOf = (taken: ReadonlySet<string>) =>
      dictatedDraft(recipe, pieces, taken, { language, sourceName: t('dictate.sourceName') });
    return (
      <>
        <DictatedReview
          recipe={recipe}
          pieces={pieces}
          temperatures={coreTemperatureWarnings(draftOf(new Set(pieces.map((piece) => piece.key))))}
          onDone={(taken) => proceed(draftOf(taken))}
          onBack={() => setStage({ step: 'link', loading: false, error: null, pageText: null })}
        />
      </>
    );
  }
  if (stage.step === 'link') {
    const openSettings = () => router.push('/settings/online');
    /** By hand: the empty form, or the translation screen with its empty fields. */
    const write = () =>
      target.kind === 'translation'
        ? router.replace({
            pathname: '/recipe/[id]/translate',
            params: { id: target.of, to: target.to },
          })
        : router.replace({
            pathname: '/recipe/new',
            params: {
              // The library adds what it knows of the dish; the name stays as typed.
              ...(dish ? { dish: dish.id } : {}),
              title: name.trim(),
              ...targetParams(target),
            },
          });
    const section = {
      draft: () => (
        <>
          <DraftSection
            ready={name.trim().length >= 2}
            // After a no the switch is off; switching it on asks again.
            wishes={{ ...wishes, useProfile: wishes.useProfile && diet.consent !== 'no' }}
            onWishesChange={(next) => {
              setWishes(next);
              if (next.useProfile && diet.consent === 'no') diet.ask();
            }}
            profile={profile}
            blocked={blocked}
            busy={writing.busy}
            error={writing.error}
            onWrite={() => {
              if (wishes.useProfile) diet.withDiet((words) => void writeDraft(words));
              else void writeDraft(NO_DIET);
            }}
            onCancel={() => {
              writingId.current += 1;
              setWriting({ busy: false, error: null });
            }}
            onOpenSettings={openSettings}
          />
          <DietConsentDialog question={diet.question} />
        </>
      ),
      find: () => (
        <ImportMealSection
          initialQuery={mealQuery}
          loading={mealState.loading}
          signedIn={email !== null}
          results={meals?.map(summaryOf) ?? null}
          error={mealState.error}
          onSearch={(query) => void findMeals(query)}
          onPick={(id) => void pickMeal(id)}
          onDraftInstead={() => openMethod('draft')}
          onOpenSettings={openSettings}
        />
      ),
      dictate: () => (
        <DictateSection
          text={spoken}
          onTextChange={setSpoken}
          blocked={blocked}
          busy={writing.busy}
          error={writing.error}
          onRead={() => void readSpoken()}
          onCancel={() => {
            writingId.current += 1;
            setWriting({ busy: false, error: null });
          }}
          onOpenSettings={openSettings}
        />
      ),
      link: () => (
        <ImportLinkSection
          loading={stage.loading}
          error={stage.error}
          pageText={stage.pageText}
          blocked={blocked}
          onRead={(text) => void read(text)}
          onReadWithAi={(text, pasted) => void readAi(text, pasted)}
          initialText={link}
          onOpenSettings={openSettings}
          onTypeInstead={write}
        />
      ),
      files: () => (
        <ImportFilesSection
          pages={pages}
          documentName={document?.name ?? null}
          busy={picker.importing > 0}
          loading={stage.loading}
          blocked={blocked}
          problem={fileProblem ?? picker.error}
          error={stage.error}
          onCamera={() => void picker.fromCamera()}
          onGallery={() => void picker.fromGallery()}
          onPickDocument={() => void choosePdfOrWord()}
          onMovePage={movePage}
          onRemovePage={removePage}
          onClearDocument={() => setDocument(null)}
          onRead={() => void readFiles()}
          onOpenSettings={openSettings}
        />
      ),
      apps: () => (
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
      ),
    };
    return (
      <>
        <StartStep
          target={target}
          header={
            <>
              {work.start ? (
                <DraftBanner at={work.start.at} onDiscard={work.discard} />
              ) : (
                <DraftCards except={draftId} />
              )}
              <ImportTargetCard
                target={target}
                onChange={setTarget}
                error={sameLanguage ? t('target.sameLanguage') : null}
              />
            </>
          }
          name={name}
          onNameChange={setName}
          open={open}
          onOpen={openMethod}
          onSeveral={() => router.push('/recipe/batch')}
          busy={stage.loading || mealState.loading || writing.busy || appsBusy}
          onWrite={write}
          onRecognize={() =>
            router.push({ pathname: '/recipe/recognize', params: targetParams(target) })
          }
          onOpenRecipe={(id) => router.push({ pathname: '/recipe/[id]', params: { id } })}
        >
          {open ? section[open]() : null}
        </StartStep>
      </>
    );
  }
  if (stage.step === 'questions') {
    const { draft, catalog, mapped, aiFields } = stage;
    const done = (answers: ImportAnswers) => {
      const values = formValues(applyAnswers(mapped, answers));
      const suggested = suggestedIn(values, aiFields);
      setStage({ step: 'review', draft, mapped, aiFields, values, suggested });
    };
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
      {place?.next ? <Stack.Screen options={{ title: t('batch.readyOpen') }} /> : null}
      <RecipeForm
        key={formVersion}
        initialValues={stage.values}
        language={draftLanguage === 'other' ? language : draftLanguage}
        initialSuggested={stage.suggested}
        draft={formDraft}
        onSubmit={onSubmit}
        saveLabel={place?.next ? t('batch.saveNext') : undefined}
        header={
          <>
            {place && place.left > 0 ? (
              <Text variant="bodyMedium" testID="batch-left">
                {t('batch.left', { count: place.left })}
              </Text>
            ) : null}
            <ImportTargetCard target={target} onChange={setTarget} reviewing />
            {stage.draft.source.kind === 'ai' ? (
              <AiDraftPanel
                profile={checkProfile(
                  applyAnswers(stage.mapped, emptyAnswers(stage.mapped.questions)).ingredients,
                  new Map(listIngredients(db).map((food) => [food.id, food])),
                  profile,
                )}
                temperatures={coreTemperatureWarnings(stage.draft)}
                onRewrite={() => {
                  setOpen('draft');
                  setStage({ step: 'link', loading: false, error: null, pageText: null });
                }}
              />
            ) : (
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
            )}
          </>
        }
      />
      {photoLoad ? (
        <StepPhotoProgress
          {...photoLoad}
          onSkip={() => stopPhotos.current()}
          onContinue={() => {
            if (savedId.current) goOn(savedId.current);
          }}
        />
      ) : null}
      <PhotoViewer
        photos={scans.map((scan) => ({ key: scan.path, uri: resolvePhotoUri(scan.path) }))}
        index={viewerIndex}
        onClose={() => setViewerIndex(null)}
      />
    </>
  );
}
