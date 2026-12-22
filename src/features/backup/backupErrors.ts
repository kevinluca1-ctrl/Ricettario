import { BackupError } from '@/db/backup/backup';

/** Key under `settings.backup.errors` for a failed backup or restore. */
export function backupErrorKey(error: unknown) {
  if (error instanceof BackupError) return error.reason;
  // Unexpected: keep the cause in the log (Metro, Sentry), the user sees a short message.
  console.error('Backup failed', error);
  return 'unknown';
}
