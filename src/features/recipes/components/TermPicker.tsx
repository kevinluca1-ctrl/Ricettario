import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Chip, Dialog, List, Portal, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { StableTextInput } from '@/components/StableTextInput';

import { useDbMutation, useDbQuery } from '@/db/DatabaseProvider';
import { listHabitRows } from '@/db/repositories/dishes';
import {
  findOrCreateTerm,
  findTermByName,
  searchTerms,
  type TermRow,
} from '@/db/repositories/terms';
import { APPLIANCE_GROUPS, TAG_GROUPS, type TermKind } from '@/db/schema/types';
import { usualTerms, type HabitField } from '@/features/suggestions/archiveHabits';
import { spacing } from '@/theme';
import { useTerms } from '../useTerms';

type Props = {
  kind: TermKind;
  label: string;
  /** Selected term ids. Single-choice kinds hold at most one. */
  value: string[];
  onChange: (ids: string[]) => void;
  multiple?: boolean;
  testID?: string;
};

/**
 * Field for cuisine, course or tags. Shows the chosen terms as chips and opens a
 * searchable picker over the term library; a custom term is offered only when
 * nothing in the library matches.
 */
export function TermField({ kind, label, value, onChange, multiple = false, testID }: Props) {
  const { t } = useTranslation('recipes');
  const { label: termLabel } = useTerms();
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.field}>
      <Text variant="labelLarge">{label}</Text>
      <View style={styles.chips}>
        {value.map((id) => (
          <Chip key={id} compact onClose={() => onChange(value.filter((v) => v !== id))}>
            {termLabel(id)}
          </Chip>
        ))}
        <Chip
          compact
          mode="outlined"
          icon={value.length > 0 && !multiple ? 'pencil' : 'plus'}
          onPress={() => setOpen(true)}
          testID={testID}
        >
          {t('form.picker.choose')}
        </Chip>
      </View>
      {open ? (
        <TermPickerDialog
          kind={kind}
          title={label}
          value={value}
          multiple={multiple}
          onChange={onChange}
          onDismiss={() => setOpen(false)}
        />
      ) : null}
    </View>
  );
}

function TermPickerDialog({
  kind,
  title,
  value,
  multiple,
  onChange,
  onDismiss,
}: {
  kind: TermKind;
  title: string;
  value: string[];
  multiple: boolean;
  onChange: (ids: string[]) => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const mutate = useDbMutation();
  const { terms, language, label } = useTerms();
  const [query, setQuery] = useState('');

  const results = searchTerms(terms, kind, query, language);
  const habits = useDbQuery(listHabitRows);
  const habitField = HABIT_FIELDS[kind];
  const usual = habitField
    ? usualTerms(habits, habitField).flatMap((id) => {
        const term = results.find((candidate) => candidate.id === id);
        return term ? [term] : [];
      })
    : [];
  const exact = query.trim() ? findTermByName(terms, kind, query) : undefined;

  const toggle = (id: string) => {
    if (!multiple) {
      onChange(value[0] === id ? [] : [id]);
      onDismiss();
      return;
    }
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  };

  const addCustom = () => {
    const id = mutate((db) => findOrCreateTerm(db, kind, query, language));
    setQuery('');
    if (!multiple) {
      onChange([id]);
      onDismiss();
    } else if (!value.includes(id)) {
      onChange([...value, id]);
    }
  };

  // Without a search, tags and equipment are shown in their groups; custom entries come last.
  const grouped = (kind === 'tag' || kind === 'appliance') && !query.trim();
  const groups: readonly string[] = kind === 'tag' ? TAG_GROUPS : APPLIANCE_GROUPS;
  const librarySections = grouped
    ? [...groups, 'custom']
        .map((group) => ({
          key: group,
          title:
            kind === 'tag'
              ? t(`tagGroups.${group}` as 'tagGroups.effort')
              : t(`applianceGroups.${group}` as 'applianceGroups.heat'),
          items: results.filter((term: TermRow) =>
            group === 'custom' ? !term.isSeeded : term.group === group,
          ),
        }))
        .filter((section) => section.items.length > 0)
    : [{ key: 'all', title: usual.length > 0 ? t('form.picker.all') : null, items: results }];
  // Without a search, the user's usual terms come first (F58).
  const showUsual = !query.trim() && usual.length > 0;
  const sections = showUsual
    ? [{ key: 'usual', title: t('form.picker.usual'), items: usual }, ...librarySections]
    : librarySections;

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title>{title}</Dialog.Title>
        <View style={styles.search}>
          <StableTextInput
            mode="outlined"
            dense
            placeholder={t('form.picker.search')}
            value={query}
            onChangeText={setQuery}
            left={<StableTextInput.Icon icon="magnify" />}
            testID={`picker-search-${kind}`}
          />
        </View>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView keyboardShouldPersistTaps="handled">
            {!multiple && !query.trim() ? (
              <List.Item
                title={t('form.picker.none')}
                left={(props) => (
                  <List.Icon
                    {...props}
                    icon={value.length === 0 ? 'radiobox-marked' : 'radiobox-blank'}
                  />
                )}
                onPress={() => {
                  onChange([]);
                  onDismiss();
                }}
              />
            ) : null}
            {sections.map((section) => (
              <View key={section.key}>
                {section.title ? <List.Subheader>{section.title}</List.Subheader> : null}
                {section.items.map((term) => {
                  const selected = value.includes(term.id);
                  const icon = pickerIcon(multiple, selected);
                  return (
                    <List.Item
                      key={term.id}
                      title={label(term.id)}
                      description={term.isSeeded ? undefined : t('form.picker.custom')}
                      left={(props) => (
                        <List.Icon
                          {...props}
                          icon={icon}
                          color={selected ? theme.colors.primary : props.color}
                        />
                      )}
                      onPress={() => toggle(term.id)}
                      testID={section.key === 'usual' ? `term-usual-${term.id}` : `term-${term.id}`}
                    />
                  );
                })}
              </View>
            ))}
            {query.trim() && results.length === 0 ? (
              <Text
                variant="bodyMedium"
                style={[styles.noMatch, { color: theme.colors.onSurfaceVariant }]}
              >
                {t('form.picker.noMatch')}
              </Text>
            ) : null}
            {query.trim() && !exact ? (
              <List.Item
                title={t('form.picker.addCustom', { name: query.trim() })}
                left={(props) => <List.Icon {...props} icon="plus" />}
                onPress={addCustom}
                testID={`picker-add-${kind}`}
              />
            ) : null}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{t('form.picker.done')}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

/** Term kinds the archive habits cover; equipment lives in its own table. */
const HABIT_FIELDS: Partial<Record<TermKind, HabitField>> = {
  cuisine: 'cuisine',
  course: 'course',
  tag: 'tags',
};

const PICKER_ICONS = {
  multiple: { on: 'checkbox-marked', off: 'checkbox-blank-outline' },
  single: { on: 'radiobox-marked', off: 'radiobox-blank' },
} as const;

function pickerIcon(multiple: boolean, selected: boolean): string {
  const set = multiple ? PICKER_ICONS.multiple : PICKER_ICONS.single;
  return selected ? set.on : set.off;
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dialog: { maxHeight: '90%' },
  search: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  scrollArea: { paddingHorizontal: 0 },
  noMatch: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
});
