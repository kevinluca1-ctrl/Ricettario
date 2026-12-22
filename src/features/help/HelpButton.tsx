import { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Button, Icon, IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { ChapterId } from '@/features/guide/chapters';
import { startChapter } from '@/features/guide/store';
import { beginChapter } from '@/features/guide/useGuideProgress';
import { spacing } from '@/theme';
import { BottomSheet } from '@/ui';

import { HELP_TOPICS, type HelpTopic } from './topics';

const LINES = ['a', 'b', 'c'] as const;

type Props = {
  topic: HelpTopic;
  /** Ground behind the icon where it stands on a photo. */
  containerColor?: string;
  style?: StyleProp<ViewStyle>;
};

/** The "?" of a screen: what it is for in three lines, and a way to be shown. */
export function HelpButton({ topic, containerColor, style }: Props) {
  const { t } = useTranslation('help');
  const theme = useTheme();
  const [open, setOpen] = useState(false);
  const { icons } = HELP_TOPICS[topic];
  const chapter: ChapterId | null =
    'chapter' in HELP_TOPICS[topic] ? (HELP_TOPICS[topic] as { chapter: ChapterId }).chapter : null;
  const title = t(`topics.${topic}.title`);
  return (
    <>
      <IconButton
        icon="help-circle-outline"
        size={containerColor ? 22 : 24}
        mode={containerColor ? 'contained' : undefined}
        containerColor={containerColor}
        iconColor={theme.colors.onSurface}
        style={style}
        accessibilityLabel={t('open', { title })}
        onPress={() => setOpen(true)}
        testID={`help-${topic}`}
      />
      <BottomSheet
        visible={open}
        onDismiss={() => setOpen(false)}
        title={title}
        testID="help-sheet"
        footer={
          <View style={styles.buttons}>
            {chapter ? (
              <Button
                mode="outlined"
                icon="school-outline"
                style={styles.grow}
                onPress={() => {
                  setOpen(false);
                  // A recipe is open already: go on from here, not from the list.
                  if (topic === 'recipe') startChapter(chapter);
                  else beginChapter(chapter);
                }}
                testID="help-show"
              >
                {t('show')}
              </Button>
            ) : null}
            <Button
              mode="contained"
              style={styles.grow}
              onPress={() => setOpen(false)}
              testID="help-close"
            >
              {t('close')}
            </Button>
          </View>
        }
      >
        <View style={styles.lines}>
          {LINES.map((line, index) => (
            <View key={line} style={styles.line}>
              <Icon source={icons[index]} size={26} color={theme.colors.primary} />
              <Text variant="bodyLarge" style={styles.grow}>
                {t(`topics.${topic}.${line}`)}
              </Text>
            </View>
          ))}
        </View>
      </BottomSheet>
    </>
  );
}

const styles = StyleSheet.create({
  lines: { padding: spacing.md, gap: spacing.md },
  line: { flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  grow: { flex: 1 },
  buttons: { flexDirection: 'row', gap: spacing.sm },
});
