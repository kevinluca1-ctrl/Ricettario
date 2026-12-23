import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { ProgressBar, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useAiAccess } from '@/features/account/useAiAccess';
import { AI_IDS, BASIC_IDS, CHAPTERS } from '@/features/guide/chapters';
import { beginChapter, useGuideProgress } from '@/features/guide/useGuideProgress';
import { spacing } from '@/theme';
import { Card, CardGroup, ListRow } from '@/ui';

/** The first steps as a list to tick off. A tap on one leads through it in the real app. */
export default function GuideScreen() {
  const { t } = useTranslation('guide');
  const { t: tc } = useTranslation();
  const theme = useTheme();
  const { configured, blocked } = useAiAccess();
  const withAi = configured && blocked !== 'ai_no_access';
  const { done } = useGuideProgress();
  const basics = done.filter((id) => BASIC_IDS.includes(id)).length;
  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text variant="bodyLarge">{t('intro')}</Text>
      <Text variant="labelLarge" style={{ color: theme.colors.primary }} testID="guide-count">
        {t('count', { done: basics, count: BASIC_IDS.length })}
      </Text>
      <View style={styles.progress}>
        <ProgressBar progress={basics / BASIC_IDS.length} style={styles.progress} />
      </View>
      {[BASIC_IDS, ...(withAi ? [AI_IDS] : [])].map((ids) => (
        <View key={ids[0]} style={styles.group}>
          <CardGroup title={ids === AI_IDS ? t('groups.ai') : t('groups.basics')}>
            {ids.map((id, index) => (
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
          </CardGroup>
          <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
            {ids === AI_IDS ? t('groups.aiHint') : t('groups.basicsHint')}
          </Text>
        </View>
      ))}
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
  group: { gap: spacing.sm },
  progress: { height: 6, borderRadius: 3 },
});
