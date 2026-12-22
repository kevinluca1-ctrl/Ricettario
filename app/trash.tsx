import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Snackbar, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import {
  daysLeft,
  listTrash,
  purgeTrash,
  restoreFromTrash,
  TRASH_DAYS,
} from '@/db/repositories/trash';
import type { TrashKind } from '@/db/schema/types';
import { deletePhotoFiles } from '@/lib/photoFiles';
import { spacing } from '@/theme';
import { Card, ConfirmDialog, EmptyState, ListRow, SelectionBar, useSelection } from '@/ui';

const ICONS: Record<TrashKind, string> = {
  recipe: 'book-open-page-variant-outline',
  stock: 'fridge-outline',
  shopping: 'cart-outline',
  photo: 'image-outline',
  food: 'food-variant',
  store: 'storefront-outline',
  price: 'tag-outline',
  home: 'home-outline',
  place: 'fridge-outline',
};

/** What was deleted in the last 30 days: put it back, or delete it for good. */
export default function TrashScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const mutate = useDbMutation();
  const entries = useDbQuery(listTrash);
  const [now] = useState(() => Date.now());
  const [purging, setPurging] = useState<readonly string[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const listed = useMemo(() => entries.map((entry) => entry.id), [entries]);
  const selection = useSelection(listed);

  const restore = (ids: readonly string[]) => {
    const result = mutate((db) => restoreFromTrash(db, ids));
    setMessage(
      result.kept > 0
        ? t('trash.notRestored', { count: result.kept })
        : t('trash.restored', { count: result.restored }),
    );
    selection.clear();
  };

  const purge = () => {
    if (purging) deletePhotoFiles(mutate((db) => purgeTrash(db, purging)).photoUris);
    setPurging(null);
    selection.clear();
  };

  return (
    <View style={styles.screen}>
      {entries.length === 0 ? (
        <EmptyState
          icon="delete-outline"
          title={t('trash.emptyTitle')}
          body={t('trash.emptyBody', { days: TRASH_DAYS })}
          testID="trash-empty"
        />
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
            {t('trash.intro', { days: TRASH_DAYS })}
          </Text>
          <Card>
            {entries.map((entry, index) => (
              <ListRow
                key={entry.id}
                plain
                divider={index > 0}
                icon={ICONS[entry.kind]}
                title={entry.title || t(`trash.kinds.${entry.kind}`)}
                description={`${t(`trash.kinds.${entry.kind}`)} · ${t('trash.daysLeft', {
                  count: daysLeft(entry.deletedAt, now),
                })}`}
                marked={selection.active ? selection.has(entry.id) : undefined}
                {...selection.row(entry.id, () => selection.toggle(entry.id))}
                end={
                  selection.active ? null : (
                    <Button
                      compact
                      onPress={() => restore([entry.id])}
                      testID={`trash-restore-${index}`}
                    >
                      {t('trash.restore')}
                    </Button>
                  )
                }
                testID={`trash-row-${index}`}
              />
            ))}
          </Card>
          {!selection.active ? (
            <Button
              icon="delete-forever-outline"
              textColor={theme.colors.error}
              onPress={() => setPurging(listed)}
              testID="trash-empty-all"
            >
              {t('trash.emptyAll')}
            </Button>
          ) : null}
        </ScrollView>
      )}
      <SelectionBar
        selection={selection}
        actions={[
          {
            key: 'restore',
            icon: 'restore',
            title: t('trash.restore'),
            onPress: () => restore(selection.ids),
            testID: 'selection-restore',
          },
          {
            key: 'purge',
            icon: 'delete-forever-outline',
            title: t('trash.purge'),
            destructive: true,
            onPress: () => setPurging(selection.ids),
            testID: 'selection-purge',
          },
        ]}
      />
      <ConfirmDialog
        visible={purging !== null}
        title={t('trash.purgeTitle', { count: purging?.length ?? 0 })}
        body={t('trash.purgeBody')}
        cancelLabel={t('trash.cancel')}
        confirmLabel={t('trash.purge')}
        onCancel={() => setPurging(null)}
        onConfirm={purge}
        destructive
        confirmTestID="trash-purge-confirm"
      />
      <Snackbar visible={message !== null} onDismiss={() => setMessage(null)} duration={4000}>
        {message ?? ''}
      </Snackbar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl },
});
