import { router } from 'expo-router';
import { Linking, ScrollView, StyleSheet, View } from 'react-native';
import { Button, Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useAiAccess } from '@/features/account/useAiAccess';
import { NEWS, newsFor } from '@/features/news/news';
import { RELEASES_URL } from '@/lib/project';
import { spacing } from '@/theme';
import { Card, CardGroup, ListRow } from '@/ui';

/** What is new, to read. The same words as in the pictures. */
export default function NewsScreen() {
  const { t } = useTranslation('news');
  const { t: tc } = useTranslation();
  const theme = useTheme();
  const { unlimited } = useAiAccess();
  const muted = { color: theme.colors.onSurfaceVariant };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Button
        mode="contained"
        icon="image-multiple-outline"
        onPress={() => router.push('/news/pictures')}
        testID="news-pictures"
      >
        {t('pictures')}
      </Button>
      {NEWS.map(({ version, items }) => (
        <CardGroup
          key={version}
          title={tc('settings.about.version', { version })}
          padded
          testID={`news-${version}`}
        >
          {newsFor(items, unlimited).map(({ key, icon }) => (
            <View key={key} style={styles.item}>
              <Icon source={icon} size={24} color={theme.colors.primary} />
              <View style={styles.text}>
                <Text variant="titleMedium">{t(`items.${key}.title`)}</Text>
                <Text variant="bodyMedium">{t(`items.${key}.body`)}</Text>
                <Text variant="bodySmall" style={muted}>
                  {t(`items.${key}.where`)}
                </Text>
              </View>
            </View>
          ))}
        </CardGroup>
      ))}
      <Card>
        <ListRow
          icon="history"
          title={tc('update.history')}
          description={tc('update.historyDescription')}
          onPress={() => void Linking.openURL(RELEASES_URL)}
          testID="news-history"
        />
      </Card>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
  item: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm },
  text: { flex: 1, gap: spacing.xs },
});
