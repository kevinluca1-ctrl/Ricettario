import { StyleSheet, View } from 'react-native';
import { Chip, Surface, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { RecipeAppliance } from '@/db/schema/types';
import { radius, spacing } from '@/theme';
import { termIcon } from '../termIcons';
import { useTerms } from '../useTerms';
import { TermField } from './TermPicker';

/**
 * Form section for special equipment. Choosing items keeps the settings of
 * items already chosen; each item can be optional and have alternatives.
 */
export function EquipmentEditor({
  value,
  onChange,
}: {
  value: RecipeAppliance[];
  onChange: (value: RecipeAppliance[]) => void;
}) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { label } = useTerms();

  const setIds = (ids: string[]) =>
    onChange(
      ids.map(
        (termId) =>
          value.find((item) => item.termId === termId) ?? {
            termId,
            optional: false,
            alternatives: [],
          },
      ),
    );
  const update = (termId: string, patch: Partial<RecipeAppliance>) =>
    onChange(value.map((item) => (item.termId === termId ? { ...item, ...patch } : item)));

  return (
    <View style={styles.editor}>
      <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('form.equipmentHint')}
      </Text>
      <TermField
        kind="appliance"
        multiple
        label={t('form.sections.equipment')}
        value={value.map((item) => item.termId)}
        onChange={setIds}
        testID="pick-equipment"
      />
      {value.map((item) => (
        <Surface
          key={item.termId}
          mode="flat"
          elevation={0}
          style={[styles.item, { backgroundColor: theme.colors.surfaceVariant }]}
        >
          <View style={styles.itemHeader}>
            <Text variant="titleSmall" style={styles.flex}>
              {label(item.termId)}
            </Text>
            <Chip
              compact
              selected={item.optional}
              showSelectedOverlay
              onPress={() => update(item.termId, { optional: !item.optional })}
              testID={`equipment-optional-${item.termId}`}
            >
              {t('form.equipmentOptional')}
            </Chip>
          </View>
          <TermField
            kind="appliance"
            multiple
            label={t('form.equipmentAlternatives')}
            value={item.alternatives}
            onChange={(alternatives) =>
              update(item.termId, {
                alternatives: alternatives.filter((id) => id !== item.termId),
              })
            }
          />
        </Surface>
      ))}
    </View>
  );
}

/** Read-only equipment list for the recipe screen. */
export function EquipmentList({ items }: { items: RecipeAppliance[] }) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const { label, byId } = useTerms();

  return (
    <View style={styles.list}>
      {items.map((item) => {
        const term = byId.get(item.termId);
        const icon = termIcon(term ?? { id: item.termId, kind: 'appliance', group: null });
        const notes = [
          item.optional ? t('detail.equipmentOptional') : null,
          item.alternatives.length > 0
            ? t('detail.alternatives', { list: item.alternatives.map(label).join(', ') })
            : null,
        ].filter((note): note is string => !!note);
        return (
          <View key={item.termId} style={styles.row}>
            {icon.kind === 'icon' ? (
              <Chip compact icon={icon.name} style={styles.iconChip}>
                {label(item.termId)}
              </Chip>
            ) : null}
            {notes.length > 0 ? (
              <Text
                variant="bodyMedium"
                style={[styles.flex, { color: theme.colors.onSurfaceVariant }]}
              >
                {notes.join(', ')}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  editor: { gap: spacing.sm },
  item: { borderRadius: radius.md, padding: spacing.sm, gap: spacing.xs },
  itemHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  list: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  iconChip: { alignSelf: 'flex-start' },
});
