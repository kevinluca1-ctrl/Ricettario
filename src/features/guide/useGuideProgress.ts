import { router } from 'expo-router';
import { useCallback, useMemo } from 'react';

import { useDbQuery } from '@/db/DatabaseProvider';
import { countForGuide } from '@/db/repositories/guide';
import { usePreferences } from '@/features/preferences/PreferencesProvider';

import { CHAPTER_IDS, CHAPTERS, type ChapterId } from './chapters';
import { startChapter } from './store';

/** Starts a chapter where it begins. */
export function beginChapter(chapter: ChapterId) {
  startChapter(chapter);
  goTo(CHAPTERS[chapter].start);
}

export function goTo(place: '/' | '/pantry' | '/settings/data' | '/settings/online') {
  // Back to the tab instead of a second copy of it on top.
  if (place === '/' || place === '/pantry') router.dismissTo(place);
  else router.navigate(place);
}

/** What the user has done already, with the guide or without it. */
export function useGuideProgress() {
  const { guideDone, setPreference } = usePreferences();
  const counts = useDbQuery(countForGuide);
  const done = useMemo(
    () =>
      CHAPTER_IDS.filter(
        (id) =>
          guideDone.includes(id) ||
          (id === 'recipe' && counts.recipes > 0) ||
          (id === 'pantry' && counts.stock > 0) ||
          (id === 'shopping' && counts.shopping > 0),
      ),
    [guideDone, counts],
  );
  const finish = useCallback(
    (chapter: ChapterId) => {
      if (!guideDone.includes(chapter)) setPreference('guideDone', [...guideDone, chapter]);
    },
    [guideDone, setPreference],
  );
  return { counts, done, finish };
}
