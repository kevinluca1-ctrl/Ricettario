// Share or export: text for a chat, a PDF or a Word file, in the language and with the optional
// blocks the user picks, handed to the system share sheet.
import { useMemo, useState } from 'react';
import { Pressable, Share, StyleSheet, View } from 'react-native';
import { Button, HelperText, Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { RecipeDetail } from '@/db/repositories/recipes';
import type { FamilyView } from '@/db/repositories/families';
import { alsoKnownAs as familyNames } from '@/db/repositories/families';
import { localizedName } from '@/db/repositories/ingredients';
import { useAtlas } from '@/features/atlas/useAtlas';
import { useCatalogQuery, useDbQuery } from '@/db/DatabaseProvider';
import { pdfAuthor } from '@/db/repositories/profile';
import { listDietDefinitions } from '@/db/repositories/nutrition';
import { classifyDiets, type DietInput } from '@/features/diets/classifyDiets';
import { recipeTitles } from '@/features/titles/titles';
import { translateDetail } from '@/features/translation/recipeTexts';
import type { RecipeView } from '@/features/translation/useRecipeView';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { i18next } from '@/i18n';
import { SUPPORTED_LANGUAGES, type Language } from '@/i18n/languages';
import { useLanguage } from '@/i18n/LanguageProvider';
import { spacing } from '@/theme';
import { BottomSheet, Chip, Segmented, SwitchRow } from '@/ui';

import { buildRecipeExport } from '../buildExport';
import { previewPictures } from '../preview';
import { ExportPreview } from './ExportPreview';
import { shareFileName } from '../fileName';
import { coverFor, renderPdf, shareDocx, sharePdf, stepPicturesFor } from '../pdf';
import {
  DEFAULT_PDF_STYLE,
  PDF_LAYOUTS,
  PDF_THEMES,
  recipeToHtml,
  type PdfFont,
  type PdfStyle,
  type PdfTheme,
} from '../recipeHtml';
import { exportLabels, exportRecipeWords } from '../labels';
import { recipeToDocx } from '../recipeDocx';
import { recipeToText } from '../recipeText';

type Props = {
  visible: boolean;
  /** The recipe with its translations; the language it is read in is the first choice. */
  view: RecipeView & { detail: RecipeDetail };
  servings: number;
  nutritionInputs: readonly DietInput[];
  family: FamilyView | null;
  onDismiss: () => void;
  /** Opens the translation of the recipe into this language. */
  onTranslate: (language: Language) => void;
  /** Replaces the system share sheet (tests). */
  share?: (message: string) => Promise<unknown>;
  /** Replaces PDF creation and sharing (tests); gets the page and the name of the file. */
  makePdf?: (html: string, fileName: string) => Promise<void>;
  /** Replaces sharing the Word file (tests). */
  makeDocx?: (bytes: Uint8Array, fileName: string, title: string) => Promise<void>;
};

type Format = 'text' | 'pdf' | 'docx';

const FONT_CHOICES: readonly (PdfFont | null)[] = [null, 'serif', 'sans'];
const ACCENTS: readonly (string | null)[] = [
  null,
  '#8a3b12',
  '#0b6e6e',
  '#a4452c',
  '#3d5a80',
  '#5b4b8a',
];

export function ShareTextDialog({
  visible,
  view,
  servings,
  nutritionInputs,
  family,
  onDismiss,
  onTranslate,
  share = (message) => Share.share({ message }),
  makePdf,
  makeDocx = shareDocx,
}: Props) {
  const theme = useTheme();
  const { t } = useTranslation('export');
  const { t: tc } = useTranslation();
  const { language: uiLanguage } = useLanguage();
  const { unitSystem, titleFirst } = usePreferences();
  const { places } = useAtlas();
  const author = useDbQuery(pdfAuthor);
  const [language, setLanguage] = useState<Language>(view.language ?? uiLanguage);
  const original = view.detail;
  const texts = view.translations.find((row) => row.language === language)?.texts;
  // Rendered only with a recipe; the first form is what the hook always has.
  const detail = useMemo(
    () => (texts && language !== view.original ? translateDetail(original, texts) : original),
    [language, original, texts, view.original],
  );
  const translated = view.languages.find((row) => row.language === language);
  const gap =
    language === view.original || translated?.missing === 0
      ? null
      : translated
        ? t('incomplete')
        : view.original
          ? t('notTranslated', { language: tc(`language.${view.original}`) })
          : t('unknownLanguage');
  const [goodToKnow, setGoodToKnow] = useState(false);
  const [macros, setMacros] = useState(true);
  const [origin, setOrigin] = useState(true);
  const [aka, setAka] = useState(true);
  const [diets, setDiets] = useState(true);
  const [format, setFormat] = useState<Format>('text');
  const dietRules = useCatalogQuery('dietDefinitions', listDietDefinitions);
  const [pdfStyle, setPdfStyle] = useState<PdfStyle>(DEFAULT_PDF_STYLE);
  const [withPhoto, setWithPhoto] = useState(true);
  const [withStepPhotos, setWithStepPhotos] = useState(true);
  const hasStepPhotos = original.steps.some((step) => step.photos.length > 0);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfFailed, setPdfFailed] = useState(false);

  const exported = useMemo(() => {
    const words = exportRecipeWords(language);
    const primary = detail.origins.find((o) => o.role === 'primary') ?? detail.origins[0];
    const place = primary ? places.byId.get(primary.placeId) : undefined;
    const fits = diets
      ? classifyDiets(dietRules, nutritionInputs, detail.recipe.servingsBase)
          .filter((result) => result.status === 'compliant')
          .flatMap((result) => dietRules.find((rule) => rule.id === result.dietId) ?? [])
      : [];
    return buildRecipeExport(detail, {
      titles: recipeTitles(
        original.recipe,
        view.translations.find((row) => row.language === language)?.title,
        { language, first: titleFirst },
      ),
      diets: fits.map((rule) => localizedName(rule.names, language)),
      language,
      servings,
      unitSystem,
      ...words,
      macros,
      origin,
      alsoKnownAs: aka,
      nutritionInputs,
      originName: place ? localizedName(place.names, language) : null,
      author,
      alsoKnownAsNames: family ? familyNames(family, original.recipe) : [],
      goodToKnow,
    });
  }, [
    aka,
    author,
    detail,
    dietRules,
    diets,
    family,
    goodToKnow,
    language,
    macros,
    nutritionInputs,
    origin,
    original,
    places,
    servings,
    titleFirst,
    unitSystem,
    view.translations,
  ]);

  const labels = exportLabels(language, detail.recipe);
  const text = recipeToText(exported, labels);
  const aiLabel = i18next.getFixedT(language, 'recipes')('illustrate.label');
  const pictures = previewPictures(original, aiLabel);

  const createFile = async () => {
    setPdfBusy(true);
    setPdfFailed(false);
    try {
      const cover = withPhoto ? await coverFor(detail) : null;
      const stepPictures =
        withStepPhotos && hasStepPhotos ? await stepPicturesFor(original, aiLabel) : [];
      const { title } = exported;
      const fileName = shareFileName(title, format === 'docx' ? 'docx' : 'pdf', { author });
      if (format === 'docx') {
        await makeDocx(
          await recipeToDocx(exported, labels, pdfStyle, cover, stepPictures),
          fileName,
          title,
        );
      } else {
        const html = recipeToHtml(exported, labels, pdfStyle, cover, stepPictures);
        if (makePdf) await makePdf(html, fileName);
        else await sharePdf(await renderPdf(html, pdfStyle.layout), fileName, title);
      }
      onDismiss();
    } catch {
      setPdfFailed(true);
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <BottomSheet
      visible={visible}
      onDismiss={onDismiss}
      title={t('title')}
      top={
        <View style={styles.top}>
          <Segmented
            value={format}
            onChange={setFormat}
            options={[
              { value: 'text', label: t('format.text'), testID: 'share-format-text' },
              { value: 'pdf', label: t('format.pdf'), testID: 'share-format-pdf' },
              { value: 'docx', label: t('format.docx'), testID: 'share-format-docx' },
            ]}
          />
          <ExportPreview
            content={{
              kind: format === 'pdf' ? pdfStyle.layout : format,
              recipe: exported,
              labels,
              style: pdfStyle,
              text,
              pictures: {
                cover: withPhoto ? pictures.cover : null,
                steps: withStepPhotos ? pictures.steps : [],
              },
            }}
          />
        </View>
      }
      footer={
        format === 'text' ? (
          <Button
            mode="contained"
            icon="share-variant-outline"
            onPress={() => {
              void share(text);
              onDismiss();
            }}
            testID="share-text-send"
          >
            {t('share')}
          </Button>
        ) : (
          <Button
            mode="contained"
            icon="file-export-outline"
            onPress={() => void createFile()}
            loading={pdfBusy}
            disabled={pdfBusy}
            testID="share-file"
          >
            {t(format === 'pdf' ? 'pdf.create' : 'docx.create')}
          </Button>
        )
      }
    >
      <View style={styles.content}>
        <Text variant="labelMedium">{t('language')}</Text>
        <View style={styles.chips}>
          {SUPPORTED_LANGUAGES.map((code) => (
            <Chip
              key={code}
              selected={language === code}
              onPress={() => setLanguage(code)}
              testID={`share-language-${code}`}
            >
              {tc(`language.${code}`)}
            </Chip>
          ))}
        </View>
        {gap ? (
          <View style={styles.gap} testID="share-not-translated">
            <Text variant="bodySmall">{gap}</Text>
            <Button
              icon="translate"
              onPress={() => onTranslate(language)}
              style={styles.start}
              testID="share-translate"
            >
              {t('translateFirst')}
            </Button>
          </View>
        ) : null}
        <Text variant="labelMedium">{t('include')}</Text>
        <SwitchRow
          flush
          title={t('macros')}
          value={macros}
          onChange={setMacros}
          testID="share-include-macros"
        />
        {detail.recipe.goodToKnow ? (
          <SwitchRow
            flush
            title={t('goodToKnow')}
            value={goodToKnow}
            onChange={setGoodToKnow}
            testID="share-include-good-to-know"
          />
        ) : null}
        <SwitchRow
          flush
          title={t('origin')}
          value={origin}
          onChange={setOrigin}
          testID="share-include-origin"
        />
        <SwitchRow
          flush
          title={t('alsoKnownAs')}
          value={aka}
          onChange={setAka}
          testID="share-include-aka"
        />
        <SwitchRow
          flush
          title={t('diets')}
          value={diets}
          onChange={setDiets}
          testID="share-include-diets"
        />
        {format === 'text' ? (
          <Text variant="bodySmall">{t('copyHint')}</Text>
        ) : (
          <>
            <SwitchRow
              flush
              title={t('pdf.photo')}
              value={withPhoto}
              onChange={setWithPhoto}
              testID="pdf-photo"
            />
            {hasStepPhotos ? (
              <SwitchRow
                flush
                title={t('pdf.stepPhotos')}
                value={withStepPhotos}
                onChange={setWithStepPhotos}
                testID="pdf-step-photos"
              />
            ) : null}
            {format === 'pdf' ? (
              <>
                <Text variant="labelMedium">{t('pdf.layout.label')}</Text>
                <Segmented
                  value={pdfStyle.layout}
                  onChange={(layout) => setPdfStyle((current) => ({ ...current, layout }))}
                  options={PDF_LAYOUTS.map((layout) => ({
                    value: layout,
                    label: t(`pdf.layout.${layout}`),
                    testID: `pdf-layout-${layout}`,
                  }))}
                />
                <Text variant="bodySmall">{t(`pdf.layout.${pdfStyle.layout}Hint`)}</Text>
              </>
            ) : null}
            <Text variant="labelMedium">{t('pdf.theme.label')}</Text>
            <View style={styles.chips}>
              {PDF_THEMES.map((look: PdfTheme) => (
                <Chip
                  key={look}
                  selected={pdfStyle.theme === look}
                  onPress={() => setPdfStyle((current) => ({ ...current, theme: look }))}
                  testID={`pdf-theme-${look}`}
                >
                  {t(`pdf.theme.${look}`)}
                </Chip>
              ))}
            </View>
            <Text variant="labelMedium">{t('pdf.colorLabel')}</Text>
            <View style={styles.chips}>
              {ACCENTS.map((accent, index) => (
                <Pressable
                  key={accent ?? 'theme'}
                  accessibilityRole="button"
                  accessibilityLabel={
                    accent ? t('pdf.colorOption', { index }) : t('pdf.colorDefault')
                  }
                  accessibilityState={{ selected: pdfStyle.accent === accent }}
                  hitSlop={4}
                  onPress={() => setPdfStyle((current) => ({ ...current, accent }))}
                  style={[
                    styles.swatch,
                    {
                      backgroundColor: accent ?? theme.colors.surface,
                      borderColor:
                        pdfStyle.accent === accent ? theme.colors.onSurface : theme.colors.outline,
                    },
                    pdfStyle.accent === accent && styles.swatchSelected,
                  ]}
                  testID={`pdf-color-${index}`}
                >
                  {pdfStyle.accent === accent ? (
                    <Icon
                      source="check"
                      size={20}
                      color={accent ? '#ffffff' : theme.colors.onSurface}
                    />
                  ) : accent ? null : (
                    // The colour of the theme chosen above.
                    <Icon source="palette-outline" size={20} color={theme.colors.onSurface} />
                  )}
                </Pressable>
              ))}
            </View>
            <Text variant="labelMedium">{t('pdf.font.label')}</Text>
            <View style={styles.chips}>
              {FONT_CHOICES.map((font) => (
                <Chip
                  key={font ?? 'theme'}
                  selected={pdfStyle.font === font}
                  onPress={() => setPdfStyle((current) => ({ ...current, font }))}
                  testID={`pdf-font-${font ?? 'theme'}`}
                >
                  {font ? t(`pdf.font.${font}`) : t('pdf.font.themeDefault')}
                </Chip>
              ))}
            </View>
            {pdfFailed ? <HelperText type="error">{t('pdf.failed')}</HelperText> : null}
          </>
        )}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  top: { gap: spacing.sm, paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  content: { gap: spacing.sm, padding: spacing.md },
  swatch: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchSelected: { borderWidth: 3 },
  gap: { gap: 4 },
  start: { alignSelf: 'flex-start' },
  chips: { flexDirection: 'row', gap: spacing.sm, flexWrap: 'wrap' },
});
