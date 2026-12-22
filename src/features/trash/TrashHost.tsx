import { useEffect, useState } from 'react';
import { Portal, Snackbar } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation } from '@/db/DatabaseProvider';
import { moveToTrash, purgeExpired, restoreFromTrash, TRASH_DAYS } from '@/db/repositories/trash';
import { deletePhotoFiles } from '@/lib/photoFiles';
import { ConfirmDialog } from '@/ui';

import { onTrashRequest, trashCount, type TrashRequest } from './requestTrash';

/** Asks before anything is deleted, moves it to the recycle bin, and offers to take it back. */
export function TrashHost() {
  const { t } = useTranslation();
  const mutate = useDbMutation();
  const [request, setRequest] = useState<TrashRequest | null>(null);
  const [undo, setUndo] = useState<{ ids: string[]; count: number } | null>(null);

  useEffect(() => onTrashRequest(setRequest), []);
  // What has been in the bin for 30 days goes for good when the app starts.
  useEffect(() => {
    deletePhotoFiles(mutate((db) => purgeExpired(db)).photoUris);
  }, [mutate]);

  const count = request ? trashCount(request) : 0;
  const title =
    count === 1 && request?.name
      ? t('trash.confirmOne', { name: request.name })
      : t('trash.confirm', { count });
  const body = [request?.note, t('trash.confirmBody', { days: TRASH_DAYS })]
    .filter(Boolean)
    .join(' ');

  const confirm = () => {
    if (!request) return;
    const ids = mutate((db) =>
      db.transaction((tx) => [
        ...moveToTrash(tx, request.kind, request.ids),
        ...(request.also ? moveToTrash(tx, request.also.kind, request.also.ids) : []),
      ]),
    );
    setRequest(null);
    setUndo(ids.length > 0 ? { ids, count: ids.length } : null);
    request.onDone?.();
  };

  return (
    <>
      <ConfirmDialog
        visible={request !== null}
        title={title}
        body={body}
        cancelLabel={t('trash.cancel')}
        confirmLabel={t('trash.delete')}
        onCancel={() => setRequest(null)}
        onConfirm={confirm}
        destructive
        confirmTestID="trash-confirm"
      />
      <Portal>
        <Snackbar
          visible={undo !== null}
          onDismiss={() => setUndo(null)}
          duration={6000}
          wrapperStyle={{ bottom: ABOVE_TABS }}
          action={{
            label: t('trash.undo'),
            onPress: () => {
              if (undo) mutate((db) => restoreFromTrash(db, undo.ids));
            },
            testID: 'trash-undo',
          }}
        >
          {undo ? t('trash.moved', { count: undo.count }) : ''}
        </Snackbar>
      </Portal>
    </>
  );
}

/** Clears the tab bar and the buttons above it. */
const ABOVE_TABS = 72;
