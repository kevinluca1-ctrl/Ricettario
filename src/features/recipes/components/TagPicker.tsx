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
import { usualTerms } from '@/features/suggestions/archiveHabits';
import { spacing } from '@/theme';
import { Chip, GroupTitle, ListRow } from '@/ui';

import { groupTags, TAG_GROUP_ICONS, type TagGroupKey } from '../tagGroups';
import { useTerms } from '../useTerms';

type Props = {
  title: string;
  /** Tag ids of the recipe. */
  value: readonly string[];
  onChange: (ids: string[]) => void;
  onDismiss: () => void;
};

/**
 * The tag library (docs/adr/0040): what the recipe has stands on top and can be taken off there;
 * below, one group opens at a time. Typing searches all groups and offers a tag of one's own.
 */
export function TagPickerDialog({ title, value, onChange, onDismiss }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const mutate = useDbMutation();
  const { terms, language, label } = useTerms();
  const [query, setQuery] = useState('');
  const searching = query.trim() !== '';

  const found = searchTerms(terms, 'tag', query, language);
  const usual = usualTerms(useDbQuery(listHabitRows), 'tags').flatMap(
    (id) => found.find((tag) => tag.id === id) ?? [],
  );
  const exists = findTermByName(terms, 'tag', query) !== undefined;
  const groups = groupTags(searching ? [] : found);
  // Without tags of one's own yet, the first group shows what this is about.
  const [open, setOpen] = useState<TagGroupKey | null>(usual.length > 0 ? null : 'effort');

  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  const addOwn = () => {
    const id = mutate((db) => findOrCreateTerm(db, 'tag', query, language));
    setQuery('');
    if (!value.includes(id)) onChange([...value, id]);
  };

  const chips = (tags: readonly TermRow[], isUsual = false) => (
    <View style={styles.chips}>
      {tags.map((tag) => (
        <Chip
          key={tag.id}
          added={value.includes(tag.id)}
          onPress={() => toggle(tag.id)}
          testID={`${isUsual ? 'term-usual' : 'term'}-${tag.id}`}
        >
          {label(tag.id)}
        </Chip>
      ))}
    </View>
  );

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title>{title}</Dialog.Title>
        <View style={styles.search}>
          <StableTextInput
            placeholder={t('form.tagPicker.search')}
            value={query}
            onChangeText={setQuery}
            left={<StableTextInput.Icon icon="magnify" />}
            testID="picker-search-tag"
          />
        </View>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {searching ? (
              <>
                {found.length > 0 ? (
                  chips(found)
                ) : (
                  <Text
                    variant="bodyMedium"
                    style={[styles.padded, { color: theme.colors.onSurfaceVariant }]}
                  >
                    {t('form.picker.noMatch')}
                  </Text>
                )}
                {exists ? null : (
                  <ListRow
                    plain
                    icon="plus"
                    title={t('form.picker.addCustom', { name: query.trim() })}
                    onPress={addOwn}
                    testID="picker-add-tag"
                  />
                )}
              </>
            ) : (
              <>
                {value.length > 0 ? (
                  <View testID="tags-of-recipe">
                    <GroupTitle style={styles.padded}>{t('form.tagPicker.inRecipe')}</GroupTitle>
                    <View style={styles.chips}>
                      {value.map((id) => (
                        <Chip
                          key={id}
                          added
                          onClose={() => toggle(id)}
                          closeIconAccessibilityLabel={t('form.picker.remove', { name: label(id) })}
                          testID={`in-recipe-${id}`}
                        >
                          {label(id)}
                        </Chip>
                      ))}
                    </View>
                  </View>
                ) : null}
                {usual.length > 0 ? (
                  <View>
                    <GroupTitle style={styles.padded}>{t('form.picker.usual')}</GroupTitle>
                    {chips(usual, true)}
                  </View>
                ) : null}
                <View>
                  {groups.map(({ key, tags }, index) => {
                    const chosen = tags.filter((tag) => value.includes(tag.id)).length;
                    return (
                      <View key={key}>
                        <ListRow
                          divider={index > 0}
                          icon={TAG_GROUP_ICONS[key]}
                          title={t(`tagGroups.${key}`)}
                          value={chosen > 0 ? String(chosen) : undefined}
                          expanded={open === key}
                          onPress={() => setOpen(open === key ? null : key)}
                          testID={`tag-group-${key}`}
                        />
                        {open === key ? chips(tags) : null}
                      </View>
                    );
                  })}
                </View>
              </>
            )}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{t('form.picker.done')}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  dialog: { maxHeight: '90%' },
  search: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
  scrollArea: { paddingHorizontal: 0 },
  content: { gap: spacing.md, paddingVertical: spacing.md },
  padded: { paddingHorizontal: spacing.md, paddingBottom: spacing.sm },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.sm,
  },
});
