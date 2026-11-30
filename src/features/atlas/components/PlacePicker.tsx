import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Dialog, IconButton, List, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { placePath, searchPlaces, type PlaceRow } from '@/db/repositories/atlas';
import { localizedName } from '@/db/repositories/ingredients';
import { spacing } from '@/theme';
import { useAtlas } from '../useAtlas';

type Props = {
  title: string;
  /** Place to start browsing from (e.g. the current choice). */
  initialPlaceId?: string | null;
  onSelect: (placeId: string) => void;
  onDismiss: () => void;
};

/**
 * Pick a place by drilling down (Italy > Sardinia > Gallura) or by searching.
 * Any level can be chosen: a recipe can be "from Sardinia" without a town.
 */
export function PlacePickerDialog({ title, initialPlaceId, onSelect, onDismiss }: Props) {
  const { t } = useTranslation('atlas');
  const theme = useTheme();
  const { places, language } = useAtlas();
  const [query, setQuery] = useState('');
  // Browse inside the parent of the current choice, so its siblings are visible.
  const [current, setCurrent] = useState<string | null>(() => {
    const place = initialPlaceId ? places.byId.get(initialPlaceId) : undefined;
    return place?.parentId ?? null;
  });

  const name = (place: PlaceRow) => localizedName(place.names, language);
  const currentPlace = current ? places.byId.get(current) : undefined;
  const breadcrumb = current ? placePath(places, current) : [];
  const children = places.children.get(current) ?? [];
  const results = useMemo(() => searchPlaces(places, query, language), [places, query, language]);
  const searching = query.trim().length >= 2;

  const select = (id: string) => {
    onSelect(id);
    onDismiss();
  };

  const row = (place: PlaceRow, description?: string) => {
    const hasChildren = (places.children.get(place.id)?.length ?? 0) > 0;
    return (
      <List.Item
        key={place.id}
        title={name(place)}
        description={description ?? t(`origin.levels.${place.level}`)}
        onPress={() => select(place.id)}
        testID={`place-${place.id}`}
        right={(props) =>
          hasChildren ? (
            <IconButton
              {...props}
              icon="chevron-right"
              accessibilityLabel={t('origin.browse', { name: name(place) })}
              onPress={() => {
                setQuery('');
                setCurrent(place.id);
              }}
              testID={`browse-${place.id}`}
            />
          ) : null
        }
      />
    );
  };

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title>{title}</Dialog.Title>
        <View style={styles.header}>
          <StableTextInput
            mode="outlined"
            dense
            placeholder={t('origin.search')}
            value={query}
            onChangeText={setQuery}
            left={<StableTextInput.Icon icon="magnify" />}
            testID="place-search"
          />
          {!searching ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.crumbs}
            >
              <Chip compact selected={current === null} onPress={() => setCurrent(null)}>
                {t('origin.all')}
              </Chip>
              {breadcrumb.map((place) => (
                <Chip
                  key={place.id}
                  compact
                  selected={place.id === current}
                  onPress={() => setCurrent(place.id)}
                >
                  {name(place)}
                </Chip>
              ))}
            </ScrollView>
          ) : null}
        </View>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView keyboardShouldPersistTaps="handled">
            {searching ? (
              results.length > 0 ? (
                results.map((place) =>
                  row(
                    place,
                    placePath(places, place.id).slice(0, -1).map(name).join(' › ') ||
                      t(`origin.levels.${place.level}`),
                  ),
                )
              ) : (
                <Text
                  variant="bodyMedium"
                  style={[styles.empty, { color: theme.colors.onSurfaceVariant }]}
                >
                  {t('origin.noResults')}
                </Text>
              )
            ) : (
              <>
                {currentPlace ? (
                  <List.Item
                    title={t('origin.selectHere', { name: name(currentPlace) })}
                    left={(props) => <List.Icon {...props} icon="map-marker-check-outline" />}
                    onPress={() => select(currentPlace.id)}
                    testID="place-select-current"
                  />
                ) : null}
                {children.map((place) => row(place))}
              </>
            )}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{t('themes.done')}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '90%' },
  header: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm, gap: spacing.sm },
  crumbs: { gap: spacing.xs },
  scrollArea: { paddingHorizontal: 0 },
  empty: { padding: spacing.lg },
});
