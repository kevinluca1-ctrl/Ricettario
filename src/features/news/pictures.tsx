// The picture of each news item: a small scene drawn with the pieces of the app itself, so what
// is shown here is recognized there. For the eye only; the text beside it says the same.
import type { ReactNode } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { useTerms } from '@/features/recipes/useTerms';
import { WELCOME_PHOTOS, type WelcomePhoto } from '@/features/welcome/photos';
import { addedColors, radius, spacing } from '@/theme';
import { Chip } from '@/ui';

import type { NewsKey } from './news';

type Tone = 'primary' | 'secondary' | 'tertiary';

/** The parts come one after the other. Phones that ask for less motion show them at once. */
const after = (order: number) => FadeInDown.delay(120 * order).duration(350);
const pop = (order: number) => ZoomIn.delay(120 * order).duration(250);

function Scene({ tone, children }: { tone: Tone; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View
      style={[styles.scene, { backgroundColor: colors[`${tone}Container`] }]}
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
    >
      {children}
    </View>
  );
}

/** Words inside a picture keep their size: the text below it grows with the phone's setting. */
function Word({ children, bold = false }: { children: string; bold?: boolean }) {
  return (
    <Text variant={bold ? 'titleSmall' : 'bodyMedium'} allowFontScaling={false} numberOfLines={1}>
      {children}
    </Text>
  );
}

function Sheet({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.sheet, { backgroundColor: colors.elevation.level3 }, style]}>
      {children}
    </View>
  );
}

/** A line of writing, too small to read. */
function Line({ width }: { width: number }) {
  const { colors } = useTheme();
  return <View style={[styles.line, { width, backgroundColor: colors.outlineVariant }]} />;
}

function Round({ icon, size = 44, tone }: { icon: string; size?: number; tone: string }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.round, { width: size, height: size, backgroundColor: tone }]}>
      <Icon source={icon} size={size * 0.55} color={colors.elevation.level3} />
    </View>
  );
}

const STACK: readonly { photo: WelcomePhoto; tilt: string; drop: number }[] = [
  { photo: 'pancakes', tilt: '-9deg', drop: 14 },
  { photo: 'cake', tilt: '0deg', drop: 0 },
  { photo: 'soup', tilt: '9deg', drop: 14 },
];

function Batch() {
  const green = addedColors(useTheme());
  return (
    <Scene tone="primary">
      <View style={styles.row}>
        {STACK.map(({ photo, tilt, drop }, i) => (
          <Animated.View key={photo} entering={after(i)} style={i === 1 ? styles.front : null}>
            <Sheet style={[styles.page, { transform: [{ rotate: tilt }, { translateY: drop }] }]}>
              <Image source={WELCOME_PHOTOS[photo]} style={styles.pagePhoto} />
              <Line width={68} />
              <Line width={46} />
              <Animated.View entering={pop(i + 4)} style={styles.tick}>
                <Round icon="check-bold" size={30} tone={green.line} />
              </Animated.View>
            </Sheet>
          </Animated.View>
        ))}
      </View>
    </Scene>
  );
}

function Field({
  label,
  value,
  filled,
  order,
}: {
  label: string;
  value: string;
  filled: boolean;
  order: number;
}) {
  const theme = useTheme();
  const green = addedColors(theme);
  return (
    <Animated.View entering={after(order)}>
      <Sheet
        style={[
          styles.field,
          filled
            ? {
                borderColor: green.line,
                borderWidth: 2,
                boxShadow: `0px 0px 8px 1px ${green.glow}`,
              }
            : { borderColor: theme.colors.outline, borderWidth: 1 },
        ]}
      >
        <View style={styles.flex}>
          <Text
            variant="labelSmall"
            allowFontScaling={false}
            style={{ color: theme.colors.onSurfaceVariant }}
          >
            {label}
          </Text>
          <Word bold>{value}</Word>
        </View>
        <Icon
          source={filled ? 'auto-fix' : 'pencil'}
          size={20}
          color={filled ? green.line : theme.colors.onSurfaceVariant}
        />
      </Sheet>
    </Animated.View>
  );
}

function Green() {
  const { t } = useTranslation('recipes');
  const { t: tn } = useTranslation('news');
  const { label } = useTerms();
  return (
    <Scene tone="secondary">
      <View style={styles.column}>
        <Field order={0} filled label={t('form.fields.title')} value={tn('picture.dish')} />
        <Field order={1} filled label={t('form.fields.course')} value={label('course.dessert')} />
        <Field order={2} filled={false} label={t('form.fields.servings')} value="12" />
      </View>
    </Scene>
  );
}

function Draft() {
  const { t } = useTranslation('news');
  const { colors } = useTheme();
  return (
    <Scene tone="tertiary">
      <View style={[styles.column, styles.center]}>
        <Animated.View entering={after(0)}>
          <Round icon="phone-in-talk" size={56} tone={colors.tertiary} />
        </Animated.View>
        <Animated.View entering={after(2)}>
          <Icon source="arrow-down" size={24} color={colors.onTertiaryContainer} />
        </Animated.View>
        <Animated.View entering={after(3)}>
          <Sheet style={styles.field}>
            <Icon source="pencil-outline" size={22} color={colors.primary} />
            <View style={styles.flex}>
              <Word bold>{t('picture.dish')}</Word>
              <Word>{t('picture.goOn')}</Word>
            </View>
            <Icon source="chevron-right" size={22} color={colors.onSurfaceVariant} />
          </Sheet>
        </Animated.View>
      </View>
    </Scene>
  );
}

const TAGS = ['one_pot', 'christmas', 'make_ahead', 'picnic', 'family', 'light'] as const;

function Tags() {
  const { terms, label } = useTerms();
  return (
    <Scene tone="secondary">
      <View style={styles.wrap}>
        {TAGS.map((slug, i) => {
          const tag = terms.find((term) => term.kind === 'tag' && term.id.endsWith(`.${slug}`));
          return tag ? (
            <Animated.View key={slug} entering={after(i)}>
              <Chip added>{label(tag.id)}</Chip>
            </Animated.View>
          ) : null;
        })}
      </View>
    </Scene>
  );
}

function Serving() {
  const { t } = useTranslation('recipes');
  const { t: tn } = useTranslation('news');
  const { colors } = useTheme();
  return (
    <Scene tone="tertiary">
      <View style={[styles.column, styles.center]}>
        <Sheet style={styles.plate}>
          {[0, 1, 2, 3].map((i) => (
            <Animated.View key={i} entering={pop(i)}>
              <Icon source="cookie" size={48} color={colors.tertiary} />
            </Animated.View>
          ))}
        </Sheet>
        <Text
          variant="titleMedium"
          allowFontScaling={false}
          style={{ color: colors.onTertiaryContainer }}
        >
          {t('detail.servingSize', { size: tn('picture.cookies') })}
        </Text>
      </View>
    </Scene>
  );
}

const GRID: readonly WelcomePhoto[] = ['pizza', 'salad', 'bread', 'curry'];

function List() {
  const { colors } = useTheme();
  return (
    <Scene tone="primary">
      <View style={styles.row}>
        <Animated.View entering={after(0)}>
          <Sheet style={styles.phone}>
            <View style={styles.grid}>
              {GRID.map((photo) => (
                <Image key={photo} source={WELCOME_PHOTOS[photo]} style={styles.tile} />
              ))}
            </View>
          </Sheet>
        </Animated.View>
        <Icon source="swap-horizontal" size={28} color={colors.onPrimaryContainer} />
        <Animated.View entering={after(2)}>
          <Sheet style={styles.phone}>
            {GRID.map((photo) => (
              <View key={photo} style={styles.listLine}>
                <Image source={WELCOME_PHOTOS[photo]} style={styles.dot} />
                <View style={styles.lines}>
                  <Line width={52} />
                  <Line width={34} />
                </View>
              </View>
            ))}
          </Sheet>
        </Animated.View>
      </View>
    </Scene>
  );
}

const WORLD: readonly WelcomePhoto[] = [
  'ramen',
  'curry',
  'pizza',
  'tagliatelle',
  'bowl',
  'noodles',
];

function World() {
  const { colors } = useTheme();
  return (
    <Scene tone="secondary">
      <View style={styles.mosaic}>
        {WORLD.map((photo) => (
          <Image key={photo} source={WELCOME_PHOTOS[photo]} style={styles.mosaicPhoto} />
        ))}
      </View>
      <Animated.View entering={pop(2)}>
        <Round icon="earth" size={84} tone={colors.primary} />
      </Animated.View>
    </Scene>
  );
}

const VOICE = [10, 22, 34, 18, 40, 26, 14, 30, 20, 10] as const;

function Feedback() {
  const { t } = useTranslation('news');
  const { colors } = useTheme();
  return (
    <Scene tone="primary">
      <View style={[styles.column, styles.center]}>
        <Animated.View entering={after(0)} style={styles.voice}>
          <Round icon="microphone" size={56} tone={colors.primary} />
          {VOICE.map((height, i) => (
            <View
              key={i}
              style={[styles.bar, { height, backgroundColor: colors.onPrimaryContainer }]}
            />
          ))}
        </Animated.View>
        <Animated.View entering={after(2)}>
          <Sheet style={styles.bubble}>
            <Word>{t('picture.idea')}</Word>
          </Sheet>
        </Animated.View>
      </View>
    </Scene>
  );
}

const PICTURES: Record<NewsKey, () => ReactNode> = {
  batch: Batch,
  green: Green,
  draft: Draft,
  tags: Tags,
  serving: Serving,
  list: List,
  world: World,
  feedback: Feedback,
};

export function NewsPicture({ item }: { item: NewsKey }) {
  const Picture = PICTURES[item];
  return <Picture />;
}

const styles = StyleSheet.create({
  scene: {
    minHeight: 236,
    borderRadius: radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.md,
  },
  sheet: { borderRadius: radius.md, boxShadow: '0px 2px 8px rgba(0, 0, 0, 0.18)' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  column: { gap: 12 },
  center: { alignItems: 'center' },
  flex: { flex: 1 },
  line: { height: 7, borderRadius: radius.full },
  round: { borderRadius: radius.full, alignItems: 'center', justifyContent: 'center' },
  page: { width: 100, padding: spacing.sm, gap: spacing.sm, paddingBottom: 14 },
  pagePhoto: { width: 84, height: 96, borderRadius: radius.sm },
  front: { zIndex: 1 },
  tick: { position: 'absolute', right: -8, bottom: -8 },
  field: {
    width: 260,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  wrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: spacing.sm,
    maxWidth: 300,
  },
  plate: { flexDirection: 'row', gap: spacing.xs, padding: spacing.md, borderRadius: radius.full },
  phone: { width: 116, height: 180, padding: 10, gap: 10, justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tile: { width: 45, height: 74, borderRadius: radius.sm },
  listLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  dot: { width: 30, height: 30, borderRadius: 6 },
  lines: { gap: 5 },
  mosaic: { ...StyleSheet.absoluteFill, flexDirection: 'row', flexWrap: 'wrap' },
  mosaicPhoto: { width: '33.33%', height: '50%' },
  voice: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  bar: { width: 5, borderRadius: radius.full },
  bubble: { paddingHorizontal: spacing.md, paddingVertical: 12, maxWidth: 300 },
});
