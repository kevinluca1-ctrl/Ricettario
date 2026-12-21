import { StyleSheet, View } from 'react-native';
import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { spacing } from '@/theme';
import { Card, CardGroup, ListRow } from '@/ui';

import type { DraftRecipe } from '../draft';

type Props = {
  /** What the last file gave; null before a file was chosen. */
  drafts: readonly DraftRecipe[] | null;
  skipped: number;
  problem: 'unreadable' | null;
  busy: boolean;
  onPickFile: () => void;
  onPick: (index: number) => void;
};

/** "From another recipe app": Paprika and Mealie exports, read into the normal review. */
export function ImportAppsSection({ drafts, skipped, problem, busy, onPickFile, onPick }: Props) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  const muted = { color: theme.colors.onSurfaceVariant };
  return (
    <View style={styles.section} testID="import-apps">
      <CardGroup title={t('import.apps.title')}>
        <ListRow
          icon="file-import-outline"
          title={t('import.apps.pick')}
          description={t('import.apps.body')}
          disabled={busy}
          onPress={onPickFile}
          testID="import-apps-pick"
        />
      </CardGroup>
      {problem ? (
        <Text variant="bodySmall" style={{ color: theme.colors.error }} testID="import-apps-error">
          {t('import.apps.unreadable')}
        </Text>
      ) : null}
      {drafts !== null && drafts.length === 0 && !problem ? (
        <Text variant="bodySmall" style={muted} testID="import-apps-none">
          {t('import.apps.none')}
        </Text>
      ) : null}
      {drafts && drafts.length > 0 ? (
        <>
          <Text variant="bodySmall" style={muted}>
            {t('import.apps.found', { count: drafts.length })}
            {skipped > 0 ? ` ${t('import.apps.skipped', { count: skipped })}` : ''}
          </Text>
          <Card>
            {drafts.slice(0, 50).map((draft, index) => (
              <ListRow
                key={`${draft.title.value}-${index}`}
                divider={index > 0}
                icon="book-open-variant"
                title={draft.title.value}
                onPress={() => onPick(index)}
                testID={`import-apps-item-${index}`}
              />
            ))}
          </Card>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ section: { gap: spacing.sm } });
