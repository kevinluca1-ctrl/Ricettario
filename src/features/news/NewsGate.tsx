import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useDbQuery } from '@/db/DatabaseProvider';
import { countRecipes } from '@/db/repositories/recipes';
import { isNewer } from '@/features/updates/release';
import { readSetting, SETTING_KEYS, writeSetting } from '@/lib/storage';

import { LATEST_NEWS } from './news';

/**
 * Opens the pictures of what is new once, on the first start after an update. Somebody new sees
 * the welcome screen instead: to them everything is new, so this version counts as explained.
 */
export function NewsGate() {
  const [unseen, setUnseen] = useState(false);
  const opened = useRef(false);
  const home = usePathname() === '/';
  const { originals } = useDbQuery(countRecipes);
  // At the start: the first recipe of somebody new is no sign of an older version.
  const [hadRecipes] = useState(originals > 0);

  useEffect(() => {
    let active = true;
    void Promise.all([
      readSetting(SETTING_KEYS.newsSeen),
      readSetting(SETTING_KEYS.welcomeSeen),
    ]).then(([seen, welcomed]) => {
      if (!active) return;
      if (seen !== null) setUnseen(isNewer(LATEST_NEWS.version, seen));
      else if (hadRecipes || welcomed !== null) setUnseen(true);
      else void writeSetting(SETTING_KEYS.newsSeen, LATEST_NEWS.version);
    });
    return () => {
      active = false;
    };
  }, [hadRecipes]);

  const open = unseen && home;
  useEffect(() => {
    if (!open || opened.current) return;
    opened.current = true;
    router.push('/news/pictures');
  }, [open]);

  return null;
}
