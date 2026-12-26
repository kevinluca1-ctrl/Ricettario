import { Image } from 'expo-image';
import { Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { resolvePhotoUri } from '@/lib/photoFiles';

import {
  CHAT_WIDTH,
  chatLines,
  fitPicture,
  ingredientColumns,
  PAGE_LOOKS,
  type PreviewKind,
  type PreviewPicture,
  type PreviewPictures,
} from '../preview';
import { pdfTokens, type PdfFont, type PdfStyle } from '../recipeHtml';
import {
  macroLine,
  servingsFact,
  stepExtras,
  type ExportLabels,
  type RecipeExport,
} from '../recipeText';

const FONT: Record<PdfFont, string | undefined> = {
  serif: Platform.select({ android: 'serif', default: 'Georgia' }),
  sans: Platform.select({ android: 'sans-serif', default: 'Helvetica Neue' }),
};
const INK = '#222222';
const MUTED = '#666666';
/** A chat as it looks nearly everywhere: a pale green bubble on beige. */
const CHAT = { page: '#efeae2', bubble: '#d9fdd3', ink: '#111b21' };

export type ExportContent = {
  kind: PreviewKind;
  recipe: RecipeExport;
  labels: ExportLabels;
  style: PdfStyle;
  /** The message, for a text. */
  text: string;
  pictures: PreviewPictures;
};

export const exportWidth = (kind: PreviewKind): number =>
  kind === 'text' ? CHAT_WIDTH : PAGE_LOOKS[kind].width;

/**
 * The page, or the chat message, in its real size in points. It is paper: always light, and the
 * text size of the phone does not change it.
 */
export function ExportPage(props: ExportContent) {
  return props.kind === 'text' ? <ChatMessage text={props.text} /> : <Paper {...props} />;
}

function ChatMessage({ text }: { text: string }) {
  return (
    <View style={styles.chat}>
      <View style={styles.bubble}>
        {chatLines(text).map((line, index) => (
          <Text
            key={index}
            allowFontScaling={false}
            style={[
              styles.chatText,
              line.look === 'bold' && styles.bold,
              line.look === 'italic' && styles.italic,
            ]}
          >
            {/* An empty text would take no room, and the gaps between the parts would go. */}
            {line.text || ' '}
          </Text>
        ))}
      </View>
    </View>
  );
}

function Paper({ kind, recipe, labels, style, pictures }: ExportContent) {
  const look = PAGE_LOOKS[kind === 'text' ? 'print' : kind];
  const { accent, font, paper, rule } = pdfTokens(style);
  const inner = look.width - 2 * look.margin;
  const docx = kind === 'docx';

  const type = (size: number, more?: TextStyle): TextStyle => ({
    fontFamily: FONT[font],
    fontSize: size,
    lineHeight: size * 1.45,
    color: INK,
    ...more,
  });
  const say = (text: string, size: number, more?: TextStyle) => (
    <Text allowFontScaling={false} style={type(size, more)}>
      {text}
    </Text>
  );
  const quiet = (text: string, size = look.small) => say(text, size, { color: MUTED });
  const heading = (text: string) => (
    <View style={[styles.heading, { borderBottomColor: rule }]}>
      {say(text, look.heading, { color: accent, fontWeight: '700' })}
    </View>
  );
  const picture = (one: PreviewPicture, maxWidth: number, maxHeight: number, fill = false) => {
    const fitted = fitPicture(one.ratio, maxWidth, maxHeight);
    return (
      <View key={one.path} style={{ width: fill ? maxWidth : fitted.width }}>
        <Image
          source={{ uri: resolvePhotoUri(one.path) }}
          style={[
            styles.photo,
            fill ? { width: maxWidth, height: Math.min(maxHeight, maxWidth / one.ratio) } : fitted,
          ]}
          contentFit="cover"
        />
        {one.credit ? quiet(one.credit, look.tiny) : null}
      </View>
    );
  };
  const note = (label: string, text: string, boxed: boolean) => (
    <View
      style={[
        styles.note,
        boxed && { borderLeftWidth: 3, borderLeftColor: accent, paddingLeft: 8 },
        boxed && !docx && { backgroundColor: `${rule}55`, paddingVertical: 6, paddingRight: 8 },
      ]}
    >
      <Text allowFontScaling={false} style={type(look.body)}>
        <Text style={styles.bold}>{label}:</Text> {text}
      </Text>
    </View>
  );

  const facts = [
    servingsFact(recipe, labels),
    recipe.totalMin ? labels.minutes(recipe.totalMin) : null,
    labels.difficulty,
    labels.spice,
    recipe.origin,
  ]
    .filter(Boolean)
    .join(' · ');
  const footer = [recipe.source ? `${labels.source}: ${recipe.source}` : null, labels.createdWith]
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      style={{
        width: look.width,
        minHeight: look.height,
        padding: look.margin,
        backgroundColor: kind === 'phone' ? paper : '#ffffff',
      }}
    >
      {recipe.otherTitle ? quiet(recipe.otherTitle.toUpperCase(), docx ? 9 : look.tiny + 1) : null}
      {say(recipe.title, look.title, {
        color: accent,
        fontWeight: '700',
        lineHeight: look.title * 1.25,
      })}
      {quiet(facts, look.facts)}
      {recipe.author && !docx ? quiet(labels.sharedBy(recipe.author)) : null}
      {recipe.alsoKnownAs.length > 0
        ? quiet(`${labels.alsoKnownAs}: ${recipe.alsoKnownAs.join(', ')}`)
        : null}
      {recipe.diets.length > 0 ? quiet(recipe.diets.join(' · ')) : null}
      {recipe.macros ? quiet(macroLine(recipe.macros, labels)) : null}
      {pictures.cover ? (
        <View style={styles.cover} testID="export-page-cover">
          {picture(pictures.cover, inner, look.cover, !docx)}
        </View>
      ) : null}

      {heading(labels.ingredients)}
      <View style={styles.columns}>
        {ingredientColumns(recipe.lines, kind === 'print' ? 2 : 1).map((rows, column) => (
          <View key={column} style={styles.column}>
            {rows.map((row, index) =>
              row.kind === 'group' ? (
                <Text
                  key={index}
                  allowFontScaling={false}
                  style={type(look.body, { color: accent, fontWeight: '700', marginTop: 6 })}
                >
                  {row.label}
                </Text>
              ) : (
                <Text key={index} allowFontScaling={false} style={type(look.body)}>
                  {row.line.amount ? <Text style={styles.bold}>{row.line.amount} </Text> : null}
                  {row.line.name}
                  {row.line.notes.length > 0 ? (
                    <Text style={styles.muted}>, {row.line.notes.join(', ')}</Text>
                  ) : null}
                </Text>
              ),
            )}
          </View>
        ))}
      </View>

      {recipe.steps.length > 0 ? heading(labels.method) : null}
      {recipe.steps.map((step, index) => {
        const extras = stepExtras(step, labels);
        const photos = pictures.steps[index] ?? [];
        const share = photos.length > 2 ? 0.31 : photos.length === 2 ? 0.48 : docx ? 1 : 0.48;
        const width = (inner - 18) * (kind === 'phone' ? 1 : share);
        return (
          <View key={index} style={styles.step}>
            <Text
              allowFontScaling={false}
              style={type(look.body, docx ? { color: accent, fontWeight: '700' } : undefined)}
            >
              {index + 1}.
            </Text>
            <View style={styles.stepBody}>
              <Text allowFontScaling={false} style={type(look.body)}>
                {step.text}
                {extras.length > 0 ? (
                  <Text style={styles.muted}> ({extras.join(', ')})</Text>
                ) : null}
              </Text>
              {photos.length > 0 ? (
                <View style={styles.stepPhotos} testID={`export-page-step-${index}`}>
                  {photos.map((one) => picture(one, one.wide ? inner - 18 : width, look.step))}
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
      {recipe.tip ? note(labels.tip, recipe.tip, true) : null}
      {recipe.goodToKnow ? note(labels.goodToKnow, recipe.goodToKnow, !docx) : null}
      <View style={styles.footer}>{quiet(footer, look.tiny)}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  chat: { width: CHAT_WIDTH, padding: 12, paddingLeft: 40, backgroundColor: CHAT.page },
  bubble: {
    backgroundColor: CHAT.bubble,
    borderRadius: 12,
    borderTopRightRadius: 2,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chatText: { fontSize: 15, lineHeight: 21, color: CHAT.ink },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  muted: { color: MUTED },
  heading: { borderBottomWidth: 1.5, marginTop: 18, marginBottom: 8, paddingBottom: 2 },
  photo: { borderRadius: 4 },
  cover: { marginTop: 10 },
  columns: { flexDirection: 'row', gap: 18 },
  column: { flex: 1, gap: 3 },
  step: { flexDirection: 'row', gap: 6, marginBottom: 6 },
  stepBody: { flex: 1 },
  stepPhotos: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  note: { marginTop: 14 },
  footer: { marginTop: 20 },
});
