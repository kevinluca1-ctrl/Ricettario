import { Stack } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbQuery } from '@/db/DatabaseProvider';
import {
  addHome,
  addPlace,
  renameHome,
  updatePlace,
  type HomeRow,
  type PlaceRow,
} from '@/db/repositories/homes';
import { listInventory, listShopping } from '@/db/repositories/pantry';
import { HomeDialog } from '@/features/pantry/components/HomeDialog';
import { PlaceDialog } from '@/features/pantry/components/PlaceDialog';
import { PLACE_ICONS } from '@/features/pantry/placeIcons';
import { usePlaces } from '@/features/pantry/usePlaces';
import { requestTrash } from '@/features/trash/requestTrash';
import { spacing } from '@/theme';
import { Card, ListRow } from '@/ui';

/** The homes, and the fridges, freezers and shelves in each. */
export default function HomesScreen() {
  const { t } = useTranslation('pantry');
  const theme = useTheme();
  const db = useDb();
  const { homes, several, homeName, placeName } = usePlaces();
  const items = useDbQuery(listInventory);
  const lines = useDbQuery(listShopping);
  const [editingHome, setEditingHome] = useState<HomeRow | 'new' | null>(null);
  const [editingPlace, setEditingPlace] = useState<{
    home: HomeRow;
    place: PlaceRow | null;
  } | null>(null);
  const countIn = (placeIds: readonly string[]) =>
    items.filter((item) => item.placeId !== null && placeIds.includes(item.placeId)).length;

  const binHome = (home: HomeRow) => {
    setEditingHome(null);
    requestTrash({
      kind: 'home',
      ids: [home.id],
      name: homeName(home),
      note: t('homes.deleteHomeNote', {
        items: countIn(home.places.map((place) => place.id)),
        lines: lines.filter((line) => line.homeId === home.id).length,
      }),
    });
  };
  const binPlace = (place: PlaceRow) => {
    setEditingPlace(null);
    const count = countIn([place.id]);
    requestTrash({
      kind: 'place',
      ids: [place.id],
      name: placeName(place),
      note: count > 0 ? t('homes.deletePlaceNote', { count }) : undefined,
    });
  };

  return (
    <>
      <Stack.Screen options={{ title: t('homes.title') }} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
          {t('homes.intro')}
        </Text>
        {homes.map((home, homeIndex) => (
          <View key={home.id} style={styles.home}>
            <View style={styles.head}>
              <Text variant="titleMedium" style={styles.title} accessibilityRole="header">
                {homeName(home)}
              </Text>
              <IconButton
                icon="pencil-outline"
                size={22}
                style={styles.edit}
                onPress={() => setEditingHome(home)}
                accessibilityLabel={t('homes.editHome', { name: homeName(home) })}
                testID={`home-edit-${homeIndex}`}
              />
            </View>
            <Card>
              {home.places.map((place, index) => (
                <ListRow
                  key={place.id}
                  plain
                  divider={index > 0}
                  icon={PLACE_ICONS[place.kind]}
                  title={placeName(place, false)}
                  description={t('homes.itemCount', { count: countIn([place.id]) })}
                  onPress={() => setEditingPlace({ home, place })}
                  testID={`place-${homeIndex}-${index}`}
                />
              ))}
              <ListRow
                plain
                divider
                icon="plus"
                title={t('homes.addPlace')}
                onPress={() => setEditingPlace({ home, place: null })}
                testID={`place-add-${homeIndex}`}
              />
            </Card>
          </View>
        ))}
        <Button
          mode="outlined"
          icon="home-plus-outline"
          onPress={() => setEditingHome('new')}
          testID="home-add"
        >
          {t('homes.addHome')}
        </Button>
      </ScrollView>
      {editingHome ? (
        <HomeDialog
          name={editingHome === 'new' ? null : homeName(editingHome)}
          onDismiss={() => setEditingHome(null)}
          onSave={(name) => {
            if (editingHome === 'new') addHome(db, name);
            else renameHome(db, editingHome.id, name);
            setEditingHome(null);
          }}
          onDelete={editingHome !== 'new' && several ? () => binHome(editingHome) : undefined}
        />
      ) : null}
      {editingPlace ? (
        <PlaceDialog
          place={editingPlace.place}
          onDismiss={() => setEditingPlace(null)}
          onSave={(input) => {
            if (editingPlace.place) updatePlace(db, editingPlace.place.id, input);
            else addPlace(db, editingPlace.home.id, input);
            setEditingPlace(null);
          }}
          onDelete={
            editingPlace.place && editingPlace.home.places.length > 1
              ? () => editingPlace.place && binPlace(editingPlace.place)
              : undefined
          }
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
  home: { gap: spacing.xs },
  head: { flexDirection: 'row', alignItems: 'center', paddingLeft: spacing.xs },
  title: { flex: 1 },
  edit: { margin: 0, width: 48, height: 48 },
});
