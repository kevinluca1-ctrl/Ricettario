import { router, usePathname } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { useDbQuery } from '@/db/DatabaseProvider';
import { countRecipes } from '@/db/repositories/recipes';
import { readSetting, SETTING_KEYS } from '@/lib/storage';

/**
 * Opens the welcome screen once, for someone new: nothing seen before and no recipe yet. Someone
 * who updates the app, or arrives by sharing a recipe into it, is not stopped.
 */
export function WelcomeGate() {
  const [fresh, setFresh] = useState(false);
  const opened = useRef(false);
  const home = usePathname() === '/';
  const { originals } = useDbQuery(countRecipes);

  useEffect(() => {
    let active = true;
    void readSetting(SETTING_KEYS.welcomeSeen).then((seen) => {
      if (active && seen === null) setFresh(true);
    });
    return () => {
      active = false;
    };
  }, []);

  const open = fresh && home && originals === 0;
  useEffect(() => {
    if (!open || opened.current) return;
    opened.current = true;
    router.push('/welcome');
  }, [open]);

  return null;
}
