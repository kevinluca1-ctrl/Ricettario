// What an app update changes in the user's own rows. It runs after new seed data came in and after
// a backup was restored: a backup may be older than the app (docs/adr/0036).
import { migrateRecipeTermsToIds } from '../repositories/terms';
import type { AppDb } from '../types';
import { adoptKnownFoods } from './adoptFoods';
import { convertTags } from './convertTags';
import { repairCutWords } from './cutWords';
import { relinkFoods } from './relinkFoods';

/** Every step may run again on rows it has already converted. */
export function convertOwnRows(db: AppDb): void {
  // Version 17: one library of tags. First, so that no old id is taken for free text.
  convertTags(db);
  // Version 2 introduced the term library: older rows hold free text.
  migrateRecipeTermsToIds(db);
  // Version 17: words the import had cut get their letters back.
  repairCutWords(db);
  // Any version: own ingredients the list knows by now.
  adoptKnownFoods(db);
  // Version 17: foods the import had recognized by half of their name.
  relinkFoods(db);
}
