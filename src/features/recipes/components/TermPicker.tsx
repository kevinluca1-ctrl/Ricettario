import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, Text, useTheme } from 'react-native-paper';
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
import { APPLIANCE_GROUPS, type TermKind } from '@/db/schema/types';
import { usualTerms, type HabitField } from '@/features/suggestions/archiveHabits';
import { spacing } from '@/theme';
import { Chip, GroupTitle, ListRow } from '@/ui';
import { useTerms } from '../useTerms';
import { TagPickerDialog } from './TagPicker';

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
 * nothing in the library matches. Tags have a picker of their own.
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
          <Chip
            key={id}
            compact
            added
            onClose={() => onChange(value.filter((v) => v !== id))}
            closeIconAccessibilityLabel={t('form.picker.remove', { name: termLabel(id) })}
            testID={`chosen-${id}`}
          >
            {termLabel(id)}
          </Chip>
        ))}
        <Chip
          compact
          icon={value.length > 0 && !multiple ? 'pencil' : 'plus'}
          onPress={() => setOpen(true)}
          testID={testID}
        >
          {t('form.picker.choose')}
        </Chip>
      </View>
      {open && kind === 'tag' ? (
        <TagPickerDialog
          title={label}
          value={value}
          onChange={onChange}
          onDismiss={() => setOpen(false)}
        />
      ) : open ? (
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

  // Without a search, equipment is shown in its groups; custom entries come last.
  const grouped = kind === 'appliance' && !query.trim();
  const librarySections = grouped
    ? [...APPLIANCE_GROUPS, 'custom' as const]
        .map((group) => ({
          key: group,
          title: t(`applianceGroups.${group}`),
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
              <ListRow
                choice="one"
                selected={value.length === 0}
                title={t('form.picker.none')}
                onPress={() => {
                  onChange([]);
                  onDismiss();
                }}
              />
            ) : null}
            {sections.map((section) => (
              <View key={section.key}>
                {section.title ? (
                  <GroupTitle style={styles.groupTitle}>{section.title}</GroupTitle>
                ) : null}
                {section.items.map((term) => (
                  <ListRow
                    key={term.id}
                    choice={multiple ? 'many' : 'one'}
                    selected={value.includes(term.id)}
                    title={label(term.id)}
                    description={term.isSeeded ? undefined : t('form.picker.custom')}
                    onPress={() => toggle(term.id)}
                    testID={section.key === 'usual' ? `term-usual-${term.id}` : `term-${term.id}`}
                  />
                ))}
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
              <ListRow
                plain
                icon="plus"
                title={t('form.picker.addCustom', { name: query.trim() })}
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

/** Kinds the archive habits cover here; equipment lives in its own table. */
const HABIT_FIELDS: Partial<Record<TermKind, HabitField>> = {
  cuisine: 'cuisine',
  course: 'course',
};

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dialog: { maxHeight: '90%' },
  search: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  scrollArea: { paddingHorizontal: 0 },
  groupTitle: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xs },
  noMatch: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm },
});
