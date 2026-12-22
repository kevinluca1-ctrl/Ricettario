import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ProgressBar, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { CHAPTER_IDS, CHAPTERS } from '@/features/guide/chapters';
import { beginChapter, useGuideProgress } from '@/features/guide/useGuideProgress';
import { spacing } from '@/theme';
import { Card, ListRow } from '@/ui';

/** The first steps as a list to tick off. A tap on one leads through it in the real app. */
export default function GuideScreen() {
  const { t } = useTranslation('guide');
  const { t: tc } = useTranslation();
  const theme = useTheme();
  const { done } = useGuideProgress();
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text variant="bodyLarge">{t('intro')}</Text>
      <Text variant="labelLarge" style={{ color: theme.colors.primary }} testID="guide-count">
        {t('count', { done: done.length, count: CHAPTER_IDS.length })}
      </Text>
      <View style={styles.progress}>
        <ProgressBar progress={done.length / CHAPTER_IDS.length} style={styles.progress} />
      </View>
      <Card>
        {CHAPTER_IDS.map((id, index) => (
          <ListRow
            key={id}
            divider={index > 0}
            icon={done.includes(id) ? 'check-circle' : CHAPTERS[id].icon}
            title={t(`chapters.${id}.title`)}
            description={done.includes(id) ? t('doneMark') : t(`chapters.${id}.about`)}
            onPress={() => beginChapter(id)}
            testID={`guide-${id}`}
          />
        ))}
      </Card>
      <Card>
        <ListRow
          icon="map-marker-path"
          title={tc('settings.about.tour')}
          description={tc('settings.about.tourDescription')}
          onPress={() => router.push('/tour')}
          testID="guide-tour"
        />
      </Card>
      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('helpHint')}
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xl * 2 },
  progress: { height: 6, borderRadius: 3 },
});
