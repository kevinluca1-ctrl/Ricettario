// When an automatic backup is due and when it must not run (docs/adr/0014). Pure.
import { z } from 'zod';

const HOUR = 60 * 60 * 1000;

export const BACKUP_INTERVALS = ['day', 'week'] as const;
export type BackupInterval = (typeof BACKUP_INTERVALS)[number];

const INTERVAL_MS: Record<BackupInterval, number> = { day: 24 * HOUR, week: 7 * 24 * HOUR };
/** After a failure: try again soon, but not at every return to the app. */
const RETRY_MS = 6 * HOUR;

/** `unreachable`: the file cannot be written or read back. `shrunk`: the user has to decide. */
const PROBLEMS = ['unreachable', 'shrunk'] as const;
export type AutoBackupProblem = (typeof PROBLEMS)[number];

const stateSchema = z.object({
  /** The document the user chose; Android keeps the app's access to it. */
  uri: z.string().min(1),
  every: z.enum(BACKUP_INTERVALS),
  /** Last time the file was written and read back. */
  savedAt: z.number().nullable(),
  /** Last time the app looked, whether or not anything had to be written. */
  checkedAt: z.number().nullable(),
  /** What the file holds, to skip writing the same again. */
  fingerprint: z.string().nullable(),
  /** Recipes in the file. */
  recipes: z.number().int(),
  problem: z.enum(PROBLEMS).nullable(),
});

export type AutoBackupState = z.infer<typeof stateSchema>;

/** Reads the stored state; anything unreadable counts as switched off. */
export function parseAutoBackup(text: string | null): AutoBackupState | null {
  if (!text) return null;
  try {
    const result = stateSchema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function isDue(state: AutoBackupState | null, now: number): boolean {
  if (!state) return false;
  if (state.checkedAt === null) return true;
  // The clock was set back: a date in the future must not stop backups for good.
  if (state.checkedAt > now) return true;
  return now - state.checkedAt >= (state.problem ? RETRY_MS : INTERVAL_MS[state.every]);
}

/**
 * True when the file holds far more recipes than the app, as after a new installation.
 * Overwriting it would destroy the backup at the moment it is needed.
 */
export function looksShrunk(inFile: number, inApp: number): boolean {
  return inFile > 0 && inApp < inFile / 2;
}
