import { router } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { IconButton, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { listDrafts, listDraftsOf, type DraftListItem } from '@/db/repositories/drafts';
import { useLanguage } from '@/i18n/LanguageProvider';
import { momentOf } from '@/lib/days';
import { spacing } from '@/theme';
import { Card, ListRow } from '@/ui';

import { tellDrafts } from '../draftEvents';
import { draftHref, translationLanguage } from '../draftIds';

/** More than these wait behind one more row. */
const SHOWN = 3;

/**
 * What was begun and not saved: all of it on the start screen, or that of one recipe on its page.
 * Nothing when everything is saved.
 */
export function DraftCards({ recipeId, except }: { recipeId?: string; except?: string }) {
  const { t } = useTranslation('recipes');
  const { t: tc } = useTranslation();
  const { language } = useLanguage();
  const [all, setAll] = useState(false);
  const drafts = useDbQuery(
    useCallback(
      (db) =>
        (recipeId ? listDraftsOf(db, recipeId) : listDrafts(db)).filter(({ id }) => id !== except),
      [except, recipeId],
    ),
  );
  if (drafts.length === 0) return null;
  const shown = all ? drafts : drafts.slice(0, SHOWN);

  const kindOf = (draft: DraftListItem) => {
    const to = translationLanguage(draft);
    return to
      ? t('draft.kinds.translation', { language: tc(`language.${to}`) })
      : t(`draft.kinds.${draft.kind === 'edit' ? 'edit' : 'new'}`);
  };

  return (
    <View style={styles.wrap}>
      <Card testID="draft-cards">
        <Text variant="titleSmall" style={styles.title}>
          {t('draft.title')}
        </Text>
        {shown.map((draft, index) => (
          <View key={draft.id} style={styles.row}>
            <View style={styles.grow}>
              <ListRow
                icon="pencil-outline"
                title={draft.title.trim() || t('draft.unnamed')}
                description={`${kindOf(draft)} · ${momentOf(draft.updatedAt, language)}`}
                onPress={() => router.push(draftHref(draft))}
                testID={`draft-open-${index}`}
              />
            </View>
            <IconButton
              icon="close"
              size={20}
              style={styles.remove}
              accessibilityLabel={t('draft.discard')}
              onPress={() => tellDrafts({ type: 'discard', id: draft.id })}
              testID={`draft-remove-${index}`}
            />
          </View>
        ))}
        {drafts.length > SHOWN ? (
          <ListRow
            title={t('draft.all', { count: drafts.length })}
            expanded={all}
            onPress={() => setAll(!all)}
            testID="draft-all"
          />
        ) : null}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: spacing.xs, paddingBottom: spacing.sm },
  title: { paddingHorizontal: spacing.md, paddingTop: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center' },
  grow: { flex: 1 },
  remove: { margin: 0, width: 48, height: 48 },
});
