import { useEffect, useState } from 'react';
import { Portal } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbMutation } from '@/db/DatabaseProvider';
import { freePhotoFiles, getDraft, removeDraft } from '@/db/repositories/drafts';
import { deletePhotoFiles } from '@/lib/photoFiles';
import { ConfirmDialog, Message } from '@/ui';

import { onDraftEvent } from './draftEvents';
import { readPayload } from './draftPayload';

/** Says that unsaved work is kept, and asks before a draft is thrown away. */
export function DraftHost() {
  const { t } = useTranslation('recipes');
  const db = useDb();
  const mutate = useDbMutation();
  const [kept, setKept] = useState<string | null>(null);
  const [asking, setAsking] = useState<{ id: string; onDone?: () => void } | null>(null);

  useEffect(
    () =>
      onDraftEvent((event) => {
        if (event.type === 'kept') setKept(event.id);
        else if (event.type === 'discard') setAsking({ id: event.id, onDone: event.onDone });
        else setKept((current) => (current === event.id ? null : current));
      }),
    [],
  );

  const discard = () => {
    if (!asking) return;
    const row = getDraft(db, asking.id);
    mutate((tx) => removeDraft(tx, asking.id));
    const free = row ? freePhotoFiles(db, readPayload(row.payload).files) : [];
    if (free.length > 0) deletePhotoFiles(free);
    setAsking(null);
    setKept(null);
    asking.onDone?.();
  };

  return (
    <>
      <ConfirmDialog
        visible={asking !== null}
        title={t('draft.discardTitle')}
        body={t('draft.discardBody')}
        cancelLabel={t('draft.stay')}
        confirmLabel={t('draft.discard')}
        onCancel={() => setAsking(null)}
        onConfirm={discard}
        destructive
        confirmTestID="draft-discard-confirm"
      />
      <Portal>
        <Message
          text={kept && t('draft.kept')}
          onDismiss={() => setKept(null)}
          wrapperStyle={{ bottom: ABOVE_TABS }}
          action={{
            label: t('draft.discard'),
            onPress: () => {
              if (kept) setAsking({ id: kept });
            },
            testID: 'draft-kept-discard',
          }}
          testID="draft-kept"
        />
      </Portal>
    </>
  );
}

/** Clears the tab bar and the buttons above it. */
const ABOVE_TABS = 72;
