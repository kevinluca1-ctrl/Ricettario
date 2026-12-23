import { useState, type ReactNode } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Appbar, Icon, Text, useTheme } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

import { PAGE_LOOKS, pageBreaks, type PreviewKind } from '../preview';
import { ExportPage, exportWidth, type ExportContent } from './ExportPage';

/** Small enough to show the arrangement of a page in a few centimeters: photo, lists, steps. */
const PANE_SCALE: Record<PreviewKind, number> = { text: 0.62, phone: 0.5, print: 0.42, docx: 0.42 };
/** From here on the text of a page can be read without a closer look. */
const READABLE = 0.9;

type Props = {
  /** Null while there is nothing to show. */
  content: ExportContent | null;
  /** Says more than "Preview", for example which recipe of several it is. */
  caption?: string;
};

/**
 * How the export will look, drawn by the app: it follows every choice at once, without making the
 * file. A tap opens it large.
 */
export function ExportPreview({ content, caption }: Props) {
  const { t } = useTranslation('export');
  const theme = useTheme();
  const { height } = useWindowDimensions();
  const [width, setWidth] = useState(0);
  const [open, setOpen] = useState(false);
  if (!content) return null;
  const natural = exportWidth(content.kind);
  const scale = Math.min(PANE_SCALE[content.kind], (width - 2 * spacing.md) / natural);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={t('preview.open')}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={[
          styles.pane,
          {
            backgroundColor: theme.colors.surfaceVariant,
            height: Math.min(260, Math.max(150, height * 0.27)),
          },
        ]}
        testID="export-preview"
      >
        {width > 0 ? (
          <View
            style={[styles.shadow, { width: natural * scale }]}
            pointerEvents="none"
            aria-hidden
            importantForAccessibility="no-hide-descendants"
          >
            <Scaled scale={scale}>
              <ExportPage {...content} />
            </Scaled>
          </View>
        ) : null}
        <View style={[styles.label, { backgroundColor: theme.colors.inverseSurface }]}>
          <Icon source="magnify-plus-outline" size={16} color={theme.colors.inverseOnSurface} />
          <Text variant="labelMedium" style={{ color: theme.colors.inverseOnSurface }}>
            {caption ?? t('preview.title')}
          </Text>
        </View>
      </Pressable>
      {open ? <LargePreview content={content} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function LargePreview({ content, onClose }: { content: ExportContent; onClose: () => void }) {
  const { t } = useTranslation('export');
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  const [zoomed, setZoomed] = useState(false);
  const [height, setHeight] = useState(0);
  const natural = exportWidth(content.kind);
  const fit = Math.min(1.2, (window.width - 2 * spacing.sm) / natural);
  const scale = zoomed ? 1.1 : fit;
  const look = content.kind === 'text' ? null : PAGE_LOOKS[content.kind];
  const breaks = look ? pageBreaks(height - 2 * look.margin, look) : [];
  return (
    <Modal visible animationType="slide" onRequestClose={onClose}>
      <View style={[styles.window, { backgroundColor: theme.colors.surfaceVariant }]}>
        <Appbar.Header elevated>
          <Appbar.Action
            icon="close"
            onPress={onClose}
            accessibilityLabel={t('preview.close')}
            testID="export-preview-close"
          />
          <Appbar.Content title={t('preview.title')} />
          {fit < READABLE ? (
            <Appbar.Action
              icon={zoomed ? 'magnify-minus-outline' : 'magnify-plus-outline'}
              onPress={() => setZoomed(!zoomed)}
              accessibilityLabel={t(zoomed ? 'preview.smaller' : 'preview.larger')}
              testID="export-preview-zoom"
            />
          ) : null}
        </Appbar.Header>
        <ScrollView
          contentContainerStyle={{ paddingBottom: insets.bottom + spacing.lg }}
          testID="export-preview-large"
        >
          <Text
            variant="bodySmall"
            style={[styles.hint, { color: theme.colors.onSurfaceVariant }]}
            testID="export-preview-hint"
          >
            {look
              ? `${t('preview.pages', { count: breaks.length + 1 })} ${t('preview.hint')}`
              : t('preview.textHint')}
          </Text>
          <ScrollView horizontal contentContainerStyle={styles.across}>
            <View style={[styles.shadow, { width: natural * scale, height: height * scale }]}>
              <Scaled scale={scale} onHeight={setHeight}>
                <ExportPage {...content} />
                {look
                  ? breaks.map((at) => (
                      <View key={at} style={[styles.break, { top: look.margin + at }]} />
                    ))
                  : null}
              </Scaled>
            </View>
          </ScrollView>
        </ScrollView>
      </View>
    </Modal>
  );
}

/** Draws its content in the real size and shrinks the picture of it, so that no line breaks move. */
function Scaled({
  scale,
  onHeight,
  children,
}: {
  scale: number;
  onHeight?: (height: number) => void;
  children: ReactNode;
}) {
  const measure = (event: LayoutChangeEvent) => onHeight?.(event.nativeEvent.layout.height);
  return (
    <View
      onLayout={measure}
      style={[styles.scaled, { transform: [{ scale }], transformOrigin: 'top left' }]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  pane: {
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    paddingTop: spacing.md,
  },
  shadow: { boxShadow: '0px 1px 6px rgba(0, 0, 0, 0.25)' },
  scaled: { position: 'absolute', top: 0, left: 0 },
  label: {
    position: 'absolute',
    right: spacing.sm,
    bottom: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  window: { flex: 1 },
  hint: { paddingHorizontal: spacing.md, paddingVertical: 12 },
  across: { paddingHorizontal: spacing.sm, flexGrow: 1, justifyContent: 'center' },
  // Where a page ends.
  break: {
    position: 'absolute',
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#999999',
  },
});
