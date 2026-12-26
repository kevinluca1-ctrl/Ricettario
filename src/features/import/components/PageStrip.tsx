import { Image } from 'expo-image';
import { ScrollView, StyleSheet, View } from 'react-native';
import { IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { resolvePhotoUri, type StoredPhoto } from '@/lib/photoFiles';
import { radius, spacing } from '@/theme';

type Props = {
  /** Photographed pages of one recipe, in order. */
  pages: readonly StoredPhoto[];
  disabled?: boolean;
  /** Without these the pages are only shown. */
  onMoveEarlier?: (index: number) => void;
  onRemove?: (index: number) => void;
  /** Start of the test ids of the strip and its buttons. */
  id: string;
};

/** The pages of a recipe next to each other: the arrow moves one forward, the cross removes it. */
export function PageStrip({ pages, disabled = false, onMoveEarlier, onRemove, id }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const muted = { color: theme.colors.onSurfaceVariant };
  return (
    <ScrollView horizontal contentContainerStyle={styles.strip} testID={`${id}s`}>
      {pages.map((page, index) => (
        <View key={page.path} style={styles.page}>
          <Image
            source={{ uri: resolvePhotoUri(page.thumbPath ?? page.path) }}
            style={onRemove ? styles.thumb : styles.small}
            contentFit="cover"
            accessibilityLabel={t('import.files.page', { index: index + 1 })}
          />
          {onRemove ? (
            <>
              <Text variant="labelSmall" style={muted}>
                {t('import.files.page', { index: index + 1 })}
              </Text>
              <View style={styles.actions}>
                <IconButton
                  icon="arrow-left"
                  size={18}
                  disabled={index === 0 || disabled}
                  accessibilityLabel={t('import.files.moveEarlier')}
                  onPress={() => onMoveEarlier?.(index)}
                  testID={`${id}-earlier-${index}`}
                />
                <IconButton
                  icon="close"
                  size={18}
                  disabled={disabled}
                  accessibilityLabel={t('import.files.remove')}
                  onPress={() => onRemove(index)}
                  testID={`${id}-remove-${index}`}
                />
              </View>
            </>
          ) : null}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  strip: { gap: spacing.sm },
  page: { alignItems: 'center', gap: spacing.xs },
  thumb: { width: 84, height: 112, borderRadius: radius.sm },
  small: { width: 48, height: 64, borderRadius: radius.sm },
  actions: { flexDirection: 'row' },
});
