// What was said and what the AI added, apart from each other (ADR-0020). An addition looks
// different, starts off, and is only taken over when the user ticks it.
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Icon, Text, TouchableRipple, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { DictatedRecipe } from '@/features/import/ai/dictateRecipe';
import type { CoreTemperatureWarning } from '@/features/import/composed';
import { formatAmount, formatNumber } from '@/features/recipes/format';
import { useRecipeFormat } from '@/features/recipes/useRecipeFormat';
import { spacing } from '@/theme';
import { BottomBar, Card, CardGroup, Check } from '@/ui';

import { PIECE_AREAS, spokenStep, type Piece } from '../recipePieces';

type Props = {
  recipe: DictatedRecipe;
  pieces: readonly Piece[];
  /** Core temperatures below the food-safety table, for all steps shown here. */
  temperatures: readonly CoreTemperatureWarning[];
  onDone: (taken: ReadonlySet<string>) => void;
  onBack: () => void;
};

/** Part of the line of their ingredient or step when they were said; a line only as an addition. */
const PARTS: readonly string[] = ['amount', 'preparation', 'duration', 'temperature'];
const ALL = 'dictated-all';
const MINUTES: readonly string[] = ['prepMin', 'cookMin', 'restMin'];

export function DictatedReview({ recipe, pieces, temperatures, onDone, onBack }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { language, unitLabel, formatMinutes } = useRecipeFormat();
  const [taken, setTaken] = useState<ReadonlySet<string>>(new Set());
  const muted = { color: theme.colors.onSurfaceVariant };
  const said = useMemo(() => new Set(pieces.filter((p) => p.said).map((p) => p.key)), [pieces]);
  const additions = pieces.filter((piece) => !piece.said);

  const set = (keys: readonly string[], on: boolean) =>
    setTaken((current) => {
      const next = new Set(current);
      for (const key of keys) {
        if (on) next.add(key);
        else next.delete(key);
      }
      return next;
    });

  type Item = DictatedRecipe['ingredientGroups'][number]['items'][number];
  const amountOf = (item: Item) =>
    [
      item.quantity === null ? null : formatAmount(item.quantity, item.unit, language),
      item.unit ? unitLabel(item.unit, item.quantity ?? 1) : item.unitText,
    ]
      .filter(Boolean)
      .join(' ');

  const valueOf = (piece: Piece): string => {
    const [first = 0, second = 0] = piece.at;
    const item = recipe.ingredientGroups[first]?.items[second];
    const step = recipe.steps[first];
    // An added line shows everything that comes with it, a said one only what was said.
    const shows = (part: string) => !piece.said || said.has(`${piece.key}:${part}`);
    switch (piece.kind) {
      case 'tag':
        return recipe.tags[first] ?? '';
      case 'theme':
        return recipe.themes[first] ?? '';
      case 'appliance':
        return recipe.appliances[first] ?? '';
      case 'group':
        return recipe.ingredientGroups[first]?.label ?? '';
      case 'ingredient': {
        if (!item) return '';
        const line = [shows('amount') ? amountOf(item) : '', item.name].filter(Boolean).join(' ');
        return item.preparation && shows('preparation') ? `${line}, ${item.preparation}` : line;
      }
      case 'amount':
        return item ? `${item.name}: ${amountOf(item)}` : '';
      case 'preparation':
        return item ? `${item.name}: ${item.preparation ?? ''}` : '';
      case 'step': {
        if (!step) return '';
        const spoken = pieces.some((other) => other.key === `${piece.key}:wording`);
        const facts = [
          step.durationMin !== null && shows('duration') ? formatMinutes(step.durationMin) : null,
          step.temperatureC !== null && shows('temperature')
            ? t('detail.temperature', { value: formatNumber(step.temperatureC, language) })
            : null,
        ].filter(Boolean);
        const text = spoken ? spokenStep(step) : step.text;
        return facts.length > 0 ? `${text} (${facts.join(', ')})` : text;
      }
      case 'wording':
        return step?.text ?? '';
      case 'duration':
        return formatMinutes(step?.durationMin ?? 0);
      case 'temperature':
        return t('detail.temperature', { value: formatNumber(step?.temperatureC ?? 0, language) });
      case 'servings':
        return formatNumber(recipe.servings ?? 0, language);
      case 'difficulty':
        return recipe.difficulty ? t(`difficulty.${recipe.difficulty}`) : '';
      case 'origin':
        return recipe.origin?.placeName ?? '';
      default: {
        const value = recipe[piece.kind];
        return MINUTES.includes(piece.kind) ? formatMinutes(Number(value)) : String(value ?? '');
      }
    }
  };
  const labelOf = (piece: Piece): string =>
    t(`dictate.kinds.${piece.kind}`, { step: (piece.at[0] ?? 0) + 1 });

  const saidLine = (piece: Piece) => (
    <View key={piece.key} style={styles.said} testID={`said-${piece.key}`}>
      <Text variant="labelMedium" style={muted}>
        {labelOf(piece)}
      </Text>
      <Text variant="bodyLarge">{valueOf(piece)}</Text>
      {piece.heard ? (
        <Text variant="bodySmall" style={[styles.heard, muted]}>
          {t('dictate.heard', { words: piece.heard })}
        </Text>
      ) : null}
    </View>
  );

  const addedLine = (piece: Piece) => {
    const on = taken.has(piece.key);
    const toggle = () => set([piece.key], !on);
    return (
      <TouchableRipple
        key={piece.key}
        onPress={toggle}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: on }}
        accessibilityLabel={t('dictate.addition', {
          label: labelOf(piece),
          value: valueOf(piece),
        })}
        style={[
          styles.added,
          {
            backgroundColor: theme.colors.tertiaryContainer,
            borderColor: theme.colors.tertiary,
            borderStyle: on ? 'solid' : 'dashed',
          },
        ]}
        testID={`added-${piece.key}`}
      >
        <View style={styles.addedRow}>
          <Check label={valueOf(piece)} checked={on} onPress={toggle} />
          <View style={styles.flex}>
            <View style={styles.mark}>
              <Icon source="creation-outline" size={14} color={theme.colors.onTertiaryContainer} />
              <Text variant="labelMedium" style={{ color: theme.colors.onTertiaryContainer }}>
                {t('dictate.byAi', { label: labelOf(piece) })}
              </Text>
            </View>
            <Text variant="bodyLarge" style={{ color: theme.colors.onTertiaryContainer }}>
              {valueOf(piece)}
            </Text>
          </View>
        </View>
      </TouchableRipple>
    );
  };

  const allButton = (keys: readonly string[], testID: string) => {
    if (keys.length === 0) return null;
    const on = keys.every((key) => taken.has(key));
    return (
      <Button
        compact
        icon={on ? 'close' : 'check-all'}
        style={styles.start}
        onPress={() => set(keys, !on)}
        testID={testID}
      >
        {on ? t('dictate.dropAll') : t('dictate.takeAll', { count: keys.length })}
      </Button>
    );
  };

  return (
    <View style={styles.screen} testID="dictated-review">
      <ScrollView contentContainerStyle={styles.content}>
        <Card padded>
          <Text variant="titleMedium">{t('dictate.reviewTitle')}</Text>
          <Text variant="bodyMedium" style={muted}>
            {additions.length > 0
              ? t('dictate.reviewBody', { count: additions.length })
              : t('dictate.reviewNone')}
          </Text>
          {temperatures.map((warning) => (
            <View key={warning.step} style={styles.mark} testID="dictated-warning">
              <Icon source="alert-outline" size={20} color={theme.colors.error} />
              <Text variant="bodyMedium" style={[styles.flex, { color: theme.colors.error }]}>
                {t('import.ai.temperature', warning)}
              </Text>
            </View>
          ))}
          {allButton(
            additions.map((piece) => piece.key),
            ALL,
          )}
        </Card>
        {PIECE_AREAS.map((area) => {
          const lines = pieces.filter(
            (piece) => piece.area === area && !(piece.said && PARTS.includes(piece.kind)),
          );
          if (lines.length === 0) return null;
          return (
            <CardGroup key={area} title={t(`dictate.areas.${area}`)}>
              <View style={styles.area}>
                {allButton(
                  lines.filter((piece) => !piece.said).map((piece) => piece.key),
                  `${ALL}-${area}`,
                )}
                {lines.map((piece) => (piece.said ? saidLine(piece) : addedLine(piece)))}
              </View>
            </CardGroup>
          );
        })}
        <Button icon="pencil-outline" onPress={onBack} testID="dictated-back">
          {t('dictate.again')}
        </Button>
      </ScrollView>
      <BottomBar>
        <Button
          mode="contained"
          icon="arrow-right"
          style={styles.flex}
          contentStyle={styles.next}
          onPress={() => onDone(taken)}
          testID="dictated-next"
        >
          {t('dictate.next')}
        </Button>
      </BottomBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
  area: { padding: 12, gap: spacing.sm },
  said: { paddingHorizontal: spacing.xs, paddingVertical: 4, gap: 2 },
  heard: { fontStyle: 'italic' },
  added: { borderWidth: 1, borderRadius: 12 },
  addedRow: { flexDirection: 'row', alignItems: 'center', gap: 4, padding: spacing.sm },
  mark: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  flex: { flex: 1 },
  start: { alignSelf: 'flex-start' },
  next: { minHeight: 48 },
});
