// Shares the selected recipes together: as text for a chat, or as one PDF or Word file.
import { useMemo, useState } from 'react';
import { Share, StyleSheet, View } from 'react-native';
import { Button, HelperText, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDb, useDbQuery } from '@/db/DatabaseProvider';
import { pdfAuthor } from '@/db/repositories/profile';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { BottomSheet, Segmented } from '@/ui';

import { collectRecipes, collectionToText, type CollectionEntry } from '../collection';
import { shareFileName } from '../fileName';
import { previewPictures } from '../preview';
import { ExportPreview } from './ExportPreview';
import { coverFor, renderPdf, shareDocx, sharePdf } from '../pdf';
import { recipesToDocx } from '../recipeDocx';
import {
  DEFAULT_PDF_STYLE,
  joinPages,
  PDF_LAYOUTS,
  recipeToHtml,
  type PdfLayout,
} from '../recipeHtml';

type Format = 'text' | 'pdf' | 'docx';
type Props = { ids: readonly string[] | null; onDismiss: () => void };

async function shareFile(
  entries: readonly CollectionEntry[],
  format: 'pdf' | 'docx',
  layout: PdfLayout,
  title: string,
  author: string | null,
) {
  const fileName = shareFileName(title, format, { author });
  const pages = [];
  for (const entry of entries) pages.push({ ...entry, cover: await coverFor(entry.detail) });
  if (format === 'docx') {
    await shareDocx(await recipesToDocx(pages), fileName, title);
    return;
  }
  const html = joinPages(
    pages.map((page) =>
      recipeToHtml(page.recipe, page.labels, { ...DEFAULT_PDF_STYLE, layout }, page.cover),
    ),
  );
  await sharePdf(await renderPdf(html, layout), fileName, title);
}

export function ShareCollectionSheet({ ids, onDismiss }: Props) {
  const { t } = useTranslation('export');
  const db = useDb();
  const { language } = useLanguage();
  const { unitSystem, titleFirst } = usePreferences();
  const author = useDbQuery(pdfAuthor);
  const [layout, setLayout] = useState<PdfLayout>('print');
  const [format, setFormat] = useState<Format>('text');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const count = ids?.length ?? 0;
  // One recipe is enough to see the look; many at once would take a moment.
  const first = useMemo(
    () => collectRecipes(db, ids?.slice(0, 1) ?? [], { language, unitSystem, titleFirst })[0],
    [db, ids, language, titleFirst, unitSystem],
  );

  const send = async () => {
    setFailed(false);
    setBusy(true);
    try {
      const entries = collectRecipes(db, ids ?? [], { language, unitSystem, titleFirst });
      if (format === 'text') await Share.share({ message: collectionToText(entries) });
      else await shareFile(entries, format, layout, t('collection.fileName', { count }), author);
      onDismiss();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={ids !== null}
      onDismiss={onDismiss}
      title={t('collection.title', { count })}
      top={
        <View style={styles.top}>
          <Segmented
            value={format}
            onChange={setFormat}
            options={[
              { value: 'text', label: t('format.text'), testID: 'collection-text' },
              { value: 'pdf', label: t('format.pdf'), testID: 'collection-pdf' },
              { value: 'docx', label: t('format.docx'), testID: 'collection-docx' },
            ]}
          />
          <ExportPreview
            caption={count > 1 ? t('preview.first') : undefined}
            content={
              first
                ? {
                    kind: format === 'pdf' ? layout : format,
                    recipe: first.recipe,
                    labels: first.labels,
                    style: { ...DEFAULT_PDF_STYLE, layout },
                    text: collectionToText([first]),
                    // Several recipes go out with their cover photo only.
                    pictures: { cover: previewPictures(first.detail, '').cover, steps: [] },
                  }
                : null
            }
          />
        </View>
      }
      footer={
        <Button
          mode="contained"
          icon="share-variant-outline"
          loading={busy}
          disabled={busy}
          onPress={() => void send()}
          testID="collection-share"
        >
          {t('share')}
        </Button>
      }
    >
      <View style={styles.content}>
        {format === 'pdf' ? (
          <>
            <Text variant="labelMedium">{t('pdf.layout.label')}</Text>
            <Segmented
              value={layout}
              onChange={setLayout}
              options={PDF_LAYOUTS.map((value) => ({
                value,
                label: t(`pdf.layout.${value}`),
                testID: `collection-layout-${value}`,
              }))}
            />
          </>
        ) : null}
        <Text variant="bodySmall">
          {format === 'text' ? t('copyHint') : t('collection.fileHint')}
        </Text>
        {failed ? <HelperText type="error">{t('pdf.failed')}</HelperText> : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  top: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  content: { gap: spacing.md, padding: spacing.md },
});
