import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { PlaceInput, PlaceRow } from '@/db/repositories/homes';
import { STORAGE_LOCATIONS, type StorageLocation } from '@/db/schema/types';
import { spacing } from '@/theme';
import { Chip, StableTextInput } from '@/ui';

import { PLACE_ICONS } from '../placeIcons';

const SPOTS = ['kitchen', 'basement', 'garage', 'storeroom'] as const;

type Props = {
  /** Null adds a place. */
  place: PlaceRow | null;
  onDismiss: () => void;
  onSave: (input: PlaceInput) => void;
  /** Missing for the last place of a home. */
  onDelete?: () => void;
};

/** What kind of storage it is, where it stands, and a name of its own if wanted. */
export function PlaceDialog({ place, onDismiss, onSave, onDelete }: Props) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const [kind, setKind] = useState<StorageLocation>(place?.kind ?? 'freezer');
  const [name, setName] = useState(place?.name ?? '');
  const [spot, setSpot] = useState(place?.spot ?? '');
  // Remounts the field when a chip fills it.
  const [round, setRound] = useState(0);
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title>{place ? t('homes.editPlace') : t('homes.addPlace')}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scroll}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            <Text variant="labelLarge">{t('homes.kind')}</Text>
            <View style={styles.chips}>
              {STORAGE_LOCATIONS.map((option) => (
                <Chip
                  key={option}
                  icon={PLACE_ICONS[option]}
                  selected={kind === option}
                  onPress={() => setKind(option)}
                  testID={`place-kind-${option}`}
                >
                  {t(`locations.${option}`)}
                </Chip>
              ))}
            </View>
            <Text variant="labelLarge">{t('homes.spot')}</Text>
            <View style={styles.chips}>
              {SPOTS.map((option) => {
                const label = t(`homes.spots.${option}`);
                return (
                  <Chip
                    key={option}
                    selected={spot === label}
                    onPress={() => {
                      setSpot(spot === label ? '' : label);
                      setRound((value) => value + 1);
                    }}
                    testID={`place-spot-${option}`}
                  >
                    {label}
                  </Chip>
                );
              })}
            </View>
            <StableTextInput
              key={round}
              label={t('homes.spotOther')}
              value={spot}
              onChangeText={setSpot}
              testID="place-spot"
            />
            <StableTextInput
              label={t('homes.placeName')}
              value={name}
              onChangeText={setName}
              testID="place-name"
            />
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          {onDelete ? (
            <Button onPress={onDelete} textColor={theme.colors.error} testID="place-delete">
              {t('dialog.delete')}
            </Button>
          ) : null}
          <Button onPress={onDismiss}>{t('dialog.cancel')}</Button>
          <Button onPress={() => onSave({ kind, name, spot })} testID="place-save">
            {t('dialog.save')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '85%' },
  scroll: { paddingHorizontal: 0 },
  content: { gap: 12, paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
