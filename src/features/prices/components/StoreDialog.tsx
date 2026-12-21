// One shop: its name, what kind it is, favourite, shown or hidden, its place in the list.
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, HelperText, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { storeNameTaken, type StoreRow } from '@/db/repositories/prices';
import { STORE_KINDS, type StoreKind } from '@/db/schema/types';
import { spacing } from '@/theme';
import { Chip, StableTextInput, SwitchRow } from '@/ui';

export type StoreChanges = Pick<StoreRow, 'name' | 'kind' | 'isFavorite' | 'isHidden'>;

type Props = {
  store: StoreRow;
  all: readonly StoreRow[];
  onCancel: () => void;
  onSave: (changes: StoreChanges) => void;
  onMove: (by: -1 | 1) => void;
  onDelete: () => void;
};

export function StoreDialog({ store, all, onCancel, onSave, onMove, onDelete }: Props) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const [name, setName] = useState(store.name);
  const [kind, setKind] = useState<StoreKind>(store.kind);
  const [favorite, setFavorite] = useState(store.isFavorite);
  const [shown, setShown] = useState(!store.isHidden);
  const empty = name.trim() === '';
  const taken = storeNameTaken(all, store.id, name);

  const index = all.findIndex((item) => item.id === store.id);
  const canMove = (by: -1 | 1) => all[index + by]?.isFavorite === store.isFavorite;

  return (
    <Portal>
      <Dialog visible onDismiss={onCancel} style={styles.dialog} testID="store-dialog">
        <Dialog.Title>{t('stores.edit')}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <StableTextInput
              mode="outlined"
              label={t('stores.name')}
              value={name}
              error={empty || taken}
              onChangeText={setName}
              testID="store-name"
            />
            {taken ? <HelperText type="error">{t('stores.taken')}</HelperText> : null}
            <Text variant="titleSmall">{t('stores.kind')}</Text>
            <View style={styles.chips}>
              {STORE_KINDS.map((option) => (
                <Chip
                  key={option}
                  selected={kind === option}
                  onPress={() => setKind(option)}
                  testID={`store-kind-${option}`}
                >
                  {t(`stores.kinds.${option}`)}
                </Chip>
              ))}
            </View>
            <View style={styles.switches}>
              <SwitchRow
                title={t('stores.favorite')}
                description={t('stores.favoriteHint')}
                value={favorite}
                onChange={setFavorite}
                testID="store-favorite"
              />
              <SwitchRow
                divider
                title={t('stores.shown')}
                value={shown}
                onChange={setShown}
                testID="store-shown"
              />
            </View>
            <View style={styles.chips}>
              <Button
                icon="arrow-up"
                disabled={!canMove(-1)}
                onPress={() => onMove(-1)}
                testID="store-up"
              >
                {t('stores.up')}
              </Button>
              <Button
                icon="arrow-down"
                disabled={!canMove(1)}
                onPress={() => onMove(1)}
                testID="store-down"
              >
                {t('stores.down')}
              </Button>
              {!store.isSeeded ? (
                <Button
                  icon="delete-outline"
                  textColor={theme.colors.error}
                  onPress={onDelete}
                  testID="store-delete"
                >
                  {t('stores.delete')}
                </Button>
              ) : null}
            </View>
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onCancel}>{t('dialog.cancel')}</Button>
          <Button
            mode="contained"
            disabled={empty || taken}
            onPress={() => onSave({ name, kind, isFavorite: favorite, isHidden: !shown })}
            testID="store-save"
          >
            {t('receipt.apply')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '92%' },
  scroll: { paddingHorizontal: 0 },
  content: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, gap: 12 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  switches: { marginHorizontal: -spacing.md },
});
