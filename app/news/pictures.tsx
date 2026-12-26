import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useAiAccess } from '@/features/account/useAiAccess';
import { LATEST_NEWS, newsFor } from '@/features/news/news';
import { NewsPicture } from '@/features/news/pictures';
import { Pager } from '@/features/welcome/Pager';
import { PhotoCover } from '@/features/welcome/PhotoCover';
import { SETTING_KEYS, writeSetting } from '@/lib/storage';
import { palette, radius, spacing } from '@/theme';

/** What is new in this version, one picture after the other. Settings opens it again. */
export default function NewsPicturesScreen() {
  const { t } = useTranslation('news');
  const { t: tw } = useTranslation('welcome');
  const theme = useTheme();
  const { unlimited } = useAiAccess();
  const items = newsFor(LATEST_NEWS.items, unlimited);
  /** Null is the cover. */
  const [index, setIndex] = useState<number | null>(null);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // However it is left (a button, the back gesture), it does not come back by itself.
  useEffect(
    () => () => {
      void writeSetting(SETTING_KEYS.newsSeen, LATEST_NEWS.version);
    },
    [],
  );

  const item = index === null ? undefined : items[index];
  if (index === null || !item) {
    return (
      <PhotoCover
        title={t('cover.title', { version: LATEST_NEWS.version })}
        body={t('cover.body')}
        main={{ label: t('cover.show'), onPress: () => setIndex(0), testID: 'news-show' }}
        skip={{ label: tw('skip'), onPress: close, testID: 'news-skip' }}
        testID="news"
      >
        <Text variant="bodySmall" style={styles.again}>
          {t('cover.again')}
        </Text>
      </PhotoCover>
    );
  }
  return (
    <Pager
      name="news"
      progress={t('progress', { step: index + 1, count: items.length })}
      skip={t('skip')}
      pages={items.map(({ key }) => ({ key, title: t(`items.${key}.title`) }))}
      index={index}
      onIndex={setIndex}
      onClose={close}
    >
      <NewsPicture item={item.key} />
      <Text variant="headlineSmall" accessibilityRole="header" testID="news-title">
        {t(`items.${item.key}.title`)}
      </Text>
      <Text variant="bodyLarge" style={{ color: theme.colors.onSurfaceVariant }}>
        {t(`items.${item.key}.body`)}
      </Text>
      <View style={[styles.where, { backgroundColor: theme.colors.surfaceVariant }]}>
        <Icon source="gesture-tap" size={24} color={theme.colors.primary} />
        <Text variant="bodyMedium" style={styles.flex}>
          {t(`items.${item.key}.where`)}
        </Text>
      </View>
    </Pager>
  );
}

const styles = StyleSheet.create({
  again: { alignSelf: 'stretch', textAlign: 'center', color: palette.night200 },
  where: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
  },
  flex: { flex: 1 },
});
