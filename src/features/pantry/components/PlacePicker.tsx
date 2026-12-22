import { StyleSheet, View } from 'react-native';

import type { StorageLocation } from '@/db/schema/types';
import { spacing } from '@/theme';
import { Chip } from '@/ui';

import { pickPlace, type WhereToPut } from '../homes';
import { PLACE_ICONS } from '../placeIcons';
import type { Places } from '../usePlaces';

type Props = {
  /** From `usePlaces`, called outside the dialog: portal content cannot read the database. */
  from: Places;
  /** Null: none is chosen yet. */
  value: WhereToPut | null;
  onChange: (where: { location: StorageLocation; placeId: string }) => void;
  testID: string;
};

/** Chips to choose the storage place: the fridge, the freezer in the basement, ... */
export function PlacePicker({ from, value, onChange, testID }: Props) {
  const chosen = value && pickPlace(from.places, value);
  return (
    <View style={styles.chips}>
      {from.places.map((place) => (
        <Chip
          key={place.id}
          icon={PLACE_ICONS[place.kind]}
          selected={place.id === chosen?.id}
          onPress={() => onChange({ location: place.kind, placeId: place.id })}
          testID={`${testID}-${from.keyOf(place)}`}
        >
          {from.placeName(place)}
        </Chip>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
