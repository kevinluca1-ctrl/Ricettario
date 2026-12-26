import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { listDishes, listHabitRows } from '@/db/repositories/dishes';
import { localizedName } from '@/db/repositories/ingredients';
import { dishText } from '@/db/repositories/discover';
import { createRecipe, getRecipe } from '@/db/repositories/recipes';
import { resumeForm } from '@/features/drafts/draftPayload';
import { useDraft } from '@/features/drafts/useDraft';
import { useFormDraft } from '@/features/drafts/useFormDraft';
import { targetFrom, targetParams, variantLink, type TargetParams } from '@/features/import/target';
import { RecipeForm } from '@/features/recipes/components/RecipeForm';
import { numberToInput } from '@/features/recipes/format';
import { toFormValues } from '@/features/recipes/form';
import type { RecipeInput } from '@/features/recipes/schema';
import { usualServings } from '@/features/suggestions/archiveHabits';
import { normalizeName } from '@/features/suggestions/match';
import { useLanguage } from '@/i18n/LanguageProvider';
import { newId } from '@/lib/id';

export default function NewRecipeScreen() {
  const { language } = useLanguage();
  const db = useDb();
  const mutate = useDbMutation();
  // A dish of the library (from Discover), a typed name, or both: then the typed name counts.
  const params = useLocalSearchParams<
    { dish?: string; title?: string; draft?: string } & TargetParams
  >();
  const { dish: dishId, title } = params;
  const [draftId] = useState(() => params.draft ?? newId());
  const draft = useDraft({ id: draftId, kind: 'new' });
  const kept = draft.start?.payload;
  const [target] = useState(() =>
    targetFrom(kept?.target ?? params, (id) => getRecipe(db, id) !== null),
  );
  const [targetInDraft] = useState(() => targetParams(target));
  // A new recipe starts with the servings most of the user's recipes have (F58).
  const [fresh] = useState(() => {
    const dish = dishId ? listDishes(db).find((row) => row.id === dishId) : undefined;
    const libraryName = dish ? localizedName(dish.names, language) : '';
    const typed = title?.trim() ?? '';
    const values = {
      ...toFormValues(null, language),
      // "carbonara" is written like in the library; "Omas Linsensuppe" stays.
      title: typed && normalizeName(typed) !== normalizeName(libraryName) ? typed : libraryName,
      ...(dish
        ? {
            dishLocalName: dish.names.local ?? '',
            wikidataId: dish.wikidataId ?? '',
            cuisine: dish.cuisine ?? '',
            course: dish.course ?? '',
            difficulty: dish.difficulty,
            goodToKnow: dishText(db, dish, language),
            origins: dish.placeId ? [{ placeId: dish.placeId, role: 'primary' as const }] : [],
          }
        : {}),
    };
    const servings = usualServings(listHabitRows(db));
    return servings === null ? values : { ...values, servings: numberToInput(servings, language) };
  });

  const [initialValues] = useState(() => (kept?.form ? resumeForm(kept.form, fresh) : fresh));
  const formDraft = useFormDraft(draft, fresh, targetInDraft);

  const onSubmit = useCallback(
    (input: RecipeInput) => {
      const id = mutate((db) =>
        db.transaction((tx) => {
          draft.removeIn(tx);
          return createRecipe(tx, input, { languageOriginal: language, ...variantLink(target) });
        }),
      );
      draft.finish();
      router.replace({ pathname: '/recipe/[id]', params: { id } });
    },
    [draft, mutate, language, target],
  );

  return (
    <RecipeForm
      initialValues={initialValues}
      initialSuggested={kept?.form?.suggested}
      draft={formDraft}
      onSubmit={onSubmit}
    />
  );
}
