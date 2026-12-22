import { useMemo, useState } from 'react';
import { FlatList, StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { fold } from '@/features/search/text';
import { spacing } from '@/theme';
import { ListRow, StableTextInput } from '@/ui';

const ON = 'radiobox-marked';
const OFF = 'radiobox-blank';
const SEARCH_FROM = 8;

export type PickOption = {
  id: string;
  label: string;
  overline?: string | null;
  description?: string;
};

type Props = {
  title: string;
  /** Explains the choice, above the list. */
  body?: string;
  options: readonly PickOption[];
  value: string | null;
  /** Offers "Not given" (null). */
  clearable?: boolean;
  onPick: (id: string | null) => void;
  onDismiss: () => void;
};

/** One of many, with a search field: countries, regions, recipes. */
export function PickDialog({
  title,
  body,
  options,
  value,
  clearable = false,
  onPick,
  onDismiss,
}: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState('');
  const shown = useMemo(() => {
    const words = fold(query);
    return words
      ? options.filter((option) => fold(`${option.label} ${option.overline ?? ''}`).includes(words))
      : options;
  }, [options, query]);
  const none: PickOption = { id: '', label: t('profile.notGiven') };
  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title>{title}</Dialog.Title>
        <View style={styles.head}>
          {body ? <Text variant="bodyMedium">{body}</Text> : null}
          {options.length >= SEARCH_FROM ? (
            <StableTextInput
              placeholder={t('profile.search')}
              value={query}
              onChangeText={setQuery}
              left={<StableTextInput.Icon icon="magnify" />}
              testID="pick-search"
            />
          ) : null}
        </View>
        <Dialog.ScrollArea style={styles.area}>
          <FlatList
            data={clearable && !query.trim() ? [none, ...shown] : shown}
            keyExtractor={(option) => option.id}
            keyboardShouldPersistTaps="handled"
            initialNumToRender={12}
            renderItem={({ item }) => (
              <ListRow
                plain
                selected={item.id === (value ?? '')}
                icon={item.id === (value ?? '') ? ON : OFF}
                title={item.label}
                overline={item.overline}
                description={item.description}
                onPress={() => {
                  onDismiss();
                  onPick(item.id || null);
                }}
                testID={`pick-${item.id || 'none'}`}
              />
            )}
            ListEmptyComponent={
              <Text variant="bodyMedium" style={styles.empty}>
                {t('profile.noMatch')}
              </Text>
            }
          />
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{t('profile.cancel')}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '90%' },
  head: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: 12 },
  area: { paddingHorizontal: 0 },
  empty: { padding: spacing.lg },
});
