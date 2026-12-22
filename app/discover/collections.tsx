import { router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, IconButton, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { localizedName } from '@/db/repositories/ingredients';
import { getProfile } from '@/db/repositories/profile';
import { COLLECTION_GROUPS } from '@/features/discover/collections';
import { CollectionGlyph, openCollection } from '@/features/discover/components/CollectionTile';
import { useCollectionChoices } from '@/features/discover/useCollectionChoices';
import { useCollections } from '@/features/discover/useCollections';
import { useDiscover } from '@/features/discover/useDiscover';
import { spacing } from '@/theme';
import { Card, ListRow } from '@/ui';

/** Every collection by group: open it, pin it to Discover, or keep it away from there. */
export default function CollectionsScreen() {
  const { t } = useTranslation('discover');
  const theme = useTheme();
  const { cuisines } = useDbQuery(getProfile);
  const { language, recipeItems, dishItems } = useDiscover();
  const entries = useCollections(recipeItems, dishItems, cuisines);
  const { pinned, hidden, togglePin, toggleHidden } = useCollectionChoices();
  const muted = { color: theme.colors.onSurfaceVariant };

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text variant="bodyMedium" style={muted}>
        {t('collections.hint')}
      </Text>
      {COLLECTION_GROUPS.map((group) => {
        const list = entries.filter(({ rule }) => rule.group === group);
        return (
          <View key={group} style={styles.group} testID={`group-${group}`}>
            <Text variant="titleMedium">{t(`collections.groups.${group}`)}</Text>
            {list.length > 0 ? (
              <Card>
                {list.map(({ rule, items }, index) => {
                  const name = localizedName(rule.names, language);
                  const isPinned = pinned.includes(rule.id);
                  const isHidden = hidden.includes(rule.id);
                  return (
                    <View
                      key={rule.id}
                      style={[
                        styles.row,
                        index > 0 && {
                          borderTopWidth: StyleSheet.hairlineWidth,
                          borderTopColor: theme.colors.outlineVariant,
                        },
                      ]}
                    >
                      <View style={styles.grow}>
                        <ListRow
                          plain
                          start={
                            <CollectionGlyph rule={rule} color={theme.colors.onSurfaceVariant} />
                          }
                          title={name}
                          description={
                            isHidden
                              ? t('collections.isHidden')
                              : t('dishCount', { count: items.size })
                          }
                          onPress={() => openCollection(rule.id)}
                          testID={`row-${rule.id}`}
                        />
                      </View>
                      <IconButton
                        icon={isPinned ? 'pin' : 'pin-outline'}
                        iconColor={isPinned ? theme.colors.primary : undefined}
                        size={20}
                        style={styles.button}
                        accessibilityLabel={t(
                          isPinned ? 'collections.unpinNamed' : 'collections.pinNamed',
                          { name },
                        )}
                        onPress={() => togglePin(rule.id)}
                        testID={`pin-${rule.id}`}
                      />
                      {group === 'mine' ? null : (
                        <IconButton
                          icon={isHidden ? 'eye-off-outline' : 'eye-outline'}
                          size={20}
                          style={styles.button}
                          accessibilityLabel={t(
                            isHidden ? 'collections.showNamed' : 'collections.hideNamed',
                            { name },
                          )}
                          onPress={() => toggleHidden(rule.id)}
                          testID={`hide-${rule.id}`}
                        />
                      )}
                    </View>
                  );
                })}
              </Card>
            ) : group === 'mine' ? (
              <Text variant="bodyMedium" style={muted}>
                {t('collections.noneMine')}
              </Text>
            ) : null}
            {group === 'mine' ? (
              <Button
                mode="outlined"
                icon="plus"
                style={styles.start}
                onPress={() => router.push('/discover/mine')}
                testID="collection-new"
              >
                {t('mine.new')}
              </Button>
            ) : null}
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
  group: { gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', paddingRight: spacing.xs },
  grow: { flex: 1 },
  button: { margin: 0, width: 44, height: 48 },
  start: { alignSelf: 'flex-start' },
});
