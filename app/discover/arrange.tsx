import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';
import { Button, Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { useDbQuery } from '@/db/DatabaseProvider';
import { getProfile } from '@/db/repositories/profile';
import { orderSections } from '@/features/discover/sections';
import { usePreferences } from '@/features/preferences/PreferencesProvider';
import { ReorderSheet } from '@/features/recipes/components/ReorderSheet';
import { spacing } from '@/theme';
import { Card, SwitchRow } from '@/ui';

/** Which sections the Discover tab shows, and in which order. */
export default function ArrangeDiscoverScreen() {
  const { t } = useTranslation('discover');
  const theme = useTheme();
  const { originCountry } = useDbQuery(getProfile);
  const { discoverOrder, discoverHidden, setPreference } = usePreferences();
  const [sorting, setSorting] = useState(false);
  const sections = orderSections(discoverOrder);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      <Text variant="bodyMedium" style={{ color: theme.colors.onSurfaceVariant }}>
        {t('arrange.hint')}
      </Text>
      <Card>
        {sections.map((section, index) => (
          <SwitchRow
            key={section}
            divider={index > 0}
            title={t(`arrange.sections.${section}`)}
            description={
              section === 'home' && !originCountry ? t('arrange.needsOrigin') : undefined
            }
            value={!discoverHidden.includes(section)}
            onChange={(on) =>
              setPreference(
                'discoverHidden',
                on
                  ? discoverHidden.filter((other) => other !== section)
                  : [...discoverHidden, section],
              )
            }
            testID={`arrange-${section}`}
          />
        ))}
      </Card>
      <Button
        mode="outlined"
        icon="swap-vertical"
        style={styles.start}
        onPress={() => setSorting(true)}
        testID="arrange-sort"
      >
        {t('arrange.sort')}
      </Button>
      {sorting ? (
        <ReorderSheet
          title={t('arrange.sort')}
          items={sections}
          keyOf={(section) => section}
          renderLabel={(section) => (
            <Text variant="bodyLarge">{t(`arrange.sections.${section}`)}</Text>
          )}
          onCancel={() => setSorting(false)}
          onDone={(order) => {
            setSorting(false);
            setPreference('discoverOrder', order);
          }}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: 20, paddingBottom: spacing.xl },
  start: { alignSelf: 'flex-start' },
});
