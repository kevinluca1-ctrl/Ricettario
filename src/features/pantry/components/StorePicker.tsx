// Where it was bought: the stores as chips (favourites first), a field to find one or type a
// new one. A typed name becomes a store on the list for next time ("Other...").
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Chip, List, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';
import type { StoreRow } from '@/db/repositories/prices';
import { fold } from '@/features/search/text';
import { spacing } from '@/theme';

/** An existing store, a typed name that becomes a new one, or neither. */
export type StoreChoice = { storeId: string | null; newName: string | null };
export const NO_STORE: StoreChoice = { storeId: null, newName: null };

type Props = {
  stores: readonly StoreRow[];
  value: StoreChoice;
  onChange: (choice: StoreChoice) => void;
  testID: string;
};

const CHIPS = 6;

export function StorePicker({ stores, value, onChange, testID }: Props) {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const picked = stores.find((store) => store.id === value.storeId);
  const [text, setText] = useState(picked?.name ?? value.newName ?? '');
  const [typing, setTyping] = useState(false);

  const needle = fold(text);
  const matches = typing
    ? stores.filter((store) => needle === '' || fold(store.name).includes(needle)).slice(0, 4)
    : [];
  const exact = stores.some((store) => fold(store.name) === needle);
  const offerNew = typing && text.trim() !== '' && !exact;
  const chips = stores.slice(0, CHIPS);
  // A store chosen from beyond the first chips stays visible as a chip.
  if (picked && !chips.some((store) => store.id === picked.id)) chips.push(picked);

  return (
    <View style={styles.box}>
      <View style={styles.chips}>
        {chips.map((store) => (
          <Chip
            key={store.id}
            selected={value.storeId === store.id}
            showSelectedOverlay
            icon={store.isFavorite ? 'star' : undefined}
            onPress={() => {
              const same = value.storeId === store.id;
              onChange(same ? NO_STORE : { storeId: store.id, newName: null });
              setText(same ? '' : store.name);
              setTyping(false);
            }}
            testID={`${testID}-chip-${store.id}`}
          >
            {store.name}
          </Chip>
        ))}
      </View>
      <StableTextInput
        mode="outlined"
        label={t('price.store')}
        value={text}
        testID={`${testID}-text`}
        onChangeText={(next) => {
          setText(next);
          setTyping(true);
          const hit = stores.find((store) => fold(store.name) === fold(next));
          onChange(
            hit
              ? { storeId: hit.id, newName: null }
              : { storeId: null, newName: next.trim() === '' ? null : next.trim() },
          );
        }}
      />
      {matches.map((store) => (
        <List.Item
          key={store.id}
          title={store.name}
          left={(p) => <List.Icon {...p} icon="storefront-outline" />}
          testID={`${testID}-option-${store.id}`}
          onPress={() => {
            onChange({ storeId: store.id, newName: null });
            setText(store.name);
            setTyping(false);
          }}
        />
      ))}
      {offerNew ? (
        <Text
          variant="bodySmall"
          style={{ color: theme.colors.onSurfaceVariant }}
          testID={`${testID}-new`}
        >
          {t('price.useNew', { name: text.trim() })}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
