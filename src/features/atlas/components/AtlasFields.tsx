import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import type { OriginRole } from '@/db/schema/types';
import { spacing } from '@/theme';
import { Chip } from '@/ui';
import { useAtlas } from '../useAtlas';
import { PlacePickerDialog } from './PlacePicker';

type Origin = { placeId: string; role: OriginRole };

/** Primary origin plus "also typical in" places. Other roles are kept untouched. */
export function OriginField({
  value,
  onChange,
}: {
  value: Origin[];
  onChange: (origins: Origin[]) => void;
}) {
  const { t } = useTranslation('atlas');
  const { placePath } = useAtlas();
  const [picking, setPicking] = useState<'primary' | 'popular_in' | null>(null);

  const primary = value.find((origin) => origin.role === 'primary');
  const popular = value.filter((origin) => origin.role === 'popular_in');
  const others = value.filter(
    (origin) => origin.role !== 'primary' && origin.role !== 'popular_in',
  );

  const choose = (placeId: string) => {
    if (picking === 'primary') {
      // A place is either the origin or "also typical", not both.
      onChange([
        { placeId, role: 'primary' },
        ...popular.filter((origin) => origin.placeId !== placeId),
        ...others,
      ]);
    } else if (
      picking === 'popular_in' &&
      placeId !== primary?.placeId &&
      !popular.some((o) => o.placeId === placeId)
    ) {
      onChange([...value, { placeId, role: 'popular_in' }]);
    }
  };

  return (
    <View style={styles.field}>
      <Text variant="labelLarge">{t('origin.primary')}</Text>
      <View style={styles.chips}>
        {primary ? (
          <Chip
            added
            icon="map-marker"
            onPress={() => setPicking('primary')}
            onClose={() => onChange(value.filter((origin) => origin !== primary))}
            closeIconAccessibilityLabel={t('fields.remove', { name: placePath(primary.placeId) })}
          >
            {placePath(primary.placeId)}
          </Chip>
        ) : (
          <Chip
            compact
            icon="map-marker-plus-outline"
            onPress={() => setPicking('primary')}
            testID="pick-origin"
          >
            {t('origin.choose')}
          </Chip>
        )}
      </View>

      <Text variant="labelLarge">{t('origin.popularIn')}</Text>
      <View style={styles.chips}>
        {popular.map((origin) => (
          <Chip
            key={origin.placeId}
            compact
            added
            onClose={() => onChange(value.filter((o) => o !== origin))}
            closeIconAccessibilityLabel={t('fields.remove', { name: placePath(origin.placeId) })}
          >
            {placePath(origin.placeId)}
          </Chip>
        ))}
        <Chip compact icon="plus" onPress={() => setPicking('popular_in')} testID="pick-popular-in">
          {t('origin.add')}
        </Chip>
      </View>

      {picking ? (
        <PlacePickerDialog
          title={picking === 'primary' ? t('origin.primary') : t('origin.popularIn')}
          initialPlaceId={primary?.placeId}
          onSelect={choose}
          onDismiss={() => setPicking(null)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
});
