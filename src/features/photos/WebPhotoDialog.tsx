import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ActivityIndicator, Button, Dialog, HelperText, Portal, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb } from '@/db/DatabaseProvider';
import { userAgent } from '@/features/suggestions/online/wikidataClient';
import { radius, spacing } from '@/theme';

import { savedWebPhotos, saveWebPhotos, searchWebPhotos } from './webPhotosClient';
import type { WebPhoto } from './webPhotos';

type Props = {
  visible: boolean;
  /** The recipe title: the only thing sent to the photo search. */
  title: string;
  /** Called with the photo the user tapped; the caller downloads and saves it. */
  onChoose: (photo: WebPhoto) => Promise<void>;
  onDismiss: () => void;
};

type State = { status: 'loading' } | { status: 'done'; photos: WebPhoto[] } | { status: 'error' };

/** "Browse web": free-licensed photos found by the recipe title. Nothing is saved until a tap. */
export function WebPhotoDialog({ visible, title, onChoose, onDismiss }: Props) {
  const { t } = useTranslation('recipes');
  const [state, setState] = useState<State>({ status: 'loading' });
  const db = useDb();
  const [attempt, setAttempt] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!visible) return;
    let active = true;
    const load = async () => {
      const saved = savedWebPhotos(db, title);
      if (saved) return saved;
      const photos = await searchWebPhotos(title);
      saveWebPhotos(db, title, photos);
      return photos;
    };
    load()
      .then((photos) => active && setState({ status: 'done', photos }))
      .catch(() => active && setState({ status: 'error' }));
    return () => {
      active = false;
      setState({ status: 'loading' });
      setFailed(false);
    };
  }, [visible, title, db, attempt]);

  const choose = async (photo: WebPhoto) => {
    setBusyId(photo.id);
    setFailed(false);
    try {
      await onChoose(photo);
    } catch {
      setFailed(true);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <Portal>
      <Dialog visible={visible} onDismiss={onDismiss} testID="web-photo-dialog">
        <Dialog.Title>{t('photos.web.title')}</Dialog.Title>
        <Dialog.ScrollArea style={styles.area}>
          <ScrollView contentContainerStyle={styles.grid}>
            {state.status === 'loading' ? (
              <ActivityIndicator testID="web-photo-loading" />
            ) : state.status === 'error' ? (
              <View>
                <HelperText type="error" testID="web-photo-error">
                  {t('photos.web.error')}
                </HelperText>
                <Button onPress={() => setAttempt((n) => n + 1)} testID="web-photo-retry">
                  {t('photos.web.retry')}
                </Button>
              </View>
            ) : state.photos.length === 0 ? (
              <Text testID="web-photo-empty">{t('photos.web.empty')}</Text>
            ) : (
              state.photos.map((photo) => (
                <Pressable
                  key={photo.id}
                  disabled={busyId !== null}
                  onPress={() => void choose(photo)}
                  accessibilityRole="button"
                  accessibilityLabel={t('photos.web.use')}
                  testID={`web-photo-${photo.id}`}
                >
                  <Image
                    source={{
                      uri: photo.thumbUrl,
                      // Wikimedia asks for a contact, also for previews.
                      ...(photo.attribution.source === 'wikimedia' && {
                        headers: { 'User-Agent': userAgent(), 'Api-User-Agent': userAgent() },
                      }),
                    }}
                    style={[styles.thumb, busyId === photo.id && styles.busy]}
                    contentFit="cover"
                  />
                </Pressable>
              ))
            )}
          </ScrollView>
        </Dialog.ScrollArea>
        <View style={styles.footer}>
          {failed ? (
            <HelperText type="error" testID="web-photo-failed">
              {t('photos.web.failed')}
            </HelperText>
          ) : (
            <Text variant="bodySmall">{t('photos.web.note')}</Text>
          )}
        </View>
        <Dialog.Actions>
          <Button onPress={onDismiss} testID="web-photo-close">
            {t('photos.web.close')}
          </Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  area: { maxHeight: 360, paddingHorizontal: spacing.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, paddingVertical: spacing.sm },
  thumb: { width: 96, height: 96, borderRadius: radius.md },
  busy: { opacity: 0.4 },
  footer: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm },
});
