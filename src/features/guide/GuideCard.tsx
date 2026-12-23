import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { IconButton } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { spacing } from '@/theme';
import { Card, ListRow } from '@/ui';

import { BASIC_IDS } from './chapters';
import { useGuide } from './store';
import { useGuideProgress } from './useGuideProgress';

/** Someone with more recipes than this knows their way around. */
const NEW_USER = 3;

/** On the start screen of a new user: how far the first steps are, until done or put away. */
export function GuideCard() {
  const { t } = useTranslation('guide');
  const { guideHidden, setPreference } = usePreferences();
  const { chapter } = useGuide();
  const { counts, done: all } = useGuideProgress();
  const done = all.filter((id) => BASIC_IDS.includes(id));
  if (guideHidden || chapter || counts.recipes > NEW_USER || done.length === BASIC_IDS.length) {
    return null;
  }
  return (
    <View style={styles.wrap}>
      <Card testID="guide-card">
        <View style={styles.row}>
          <View style={styles.grow}>
            <ListRow
              plain
              icon="school-outline"
              title={t('title')}
              description={t('count', { done: done.length, count: BASIC_IDS.length })}
              onPress={() => router.push('/guide')}
              testID="guide-card-open"
            />
          </View>
          <IconButton
            icon="close"
            size={20}
            style={styles.close}
            accessibilityLabel={t('hide')}
            onPress={() => setPreference('guideHidden', true)}
            testID="guide-card-hide"
          />
        </View>
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.xs, paddingBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  close: { margin: 0, width: 48, height: 48 },
});
