import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Button, Dialog, Portal, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { THEME_TYPES, type OriginRole } from '@/db/schema/types';
import { localizedName } from '@/db/repositories/ingredients';
import { spacing } from '@/theme';
import { Chip, GroupTitle, ListRow } from '@/ui';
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

export function ThemeField({
  value,
  onChange,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const { t } = useTranslation('atlas');
  const { themeName } = useAtlas();
  const [open, setOpen] = useState(false);

  return (
    <View style={styles.field}>
      <Text variant="labelLarge">{t('themes.title')}</Text>
      <View style={styles.chips}>
        {value.map((id) => (
          <Chip
            key={id}
            compact
            added
            onClose={() => onChange(value.filter((v) => v !== id))}
            closeIconAccessibilityLabel={t('fields.remove', { name: themeName(id) })}
            testID={`chosen-${id}`}
          >
            {themeName(id)}
          </Chip>
        ))}
        <Chip compact icon="plus" onPress={() => setOpen(true)} testID="pick-themes">
          {t('themes.choose')}
        </Chip>
      </View>
      {open ? (
        <ThemePickerDialog value={value} onChange={onChange} onDismiss={() => setOpen(false)} />
      ) : null}
    </View>
  );
}

function ThemePickerDialog({
  value,
  onChange,
  onDismiss,
}: {
  value: string[];
  onChange: (ids: string[]) => void;
  onDismiss: () => void;
}) {
  const { t } = useTranslation('atlas');
  const { themes, language } = useAtlas();
  const sections = THEME_TYPES.map((type) => ({
    type,
    items: themes.filter((theme) => theme.type === type),
  })).filter((section) => section.items.length > 0);
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);

  return (
    <Portal>
      <Dialog visible onDismiss={onDismiss} style={styles.dialog}>
        <Dialog.Title>{t('themes.title')}</Dialog.Title>
        <Dialog.ScrollArea style={styles.scrollArea}>
          <ScrollView>
            {sections.map((section) => (
              <View key={section.type}>
                <GroupTitle style={styles.groupTitle}>
                  {t(`themes.types.${section.type}`)}
                </GroupTitle>
                {section.items.map((theme) => (
                  <ListRow
                    key={theme.id}
                    choice="many"
                    selected={value.includes(theme.id)}
                    title={localizedName(theme.names, language)}
                    onPress={() => toggle(theme.id)}
                    testID={`theme-${theme.id}`}
                  />
                ))}
              </View>
            ))}
          </ScrollView>
        </Dialog.ScrollArea>
        <Dialog.Actions>
          <Button onPress={onDismiss}>{t('themes.done')}</Button>
        </Dialog.Actions>
      </Dialog>
    </Portal>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  dialog: { maxHeight: '90%' },
  scrollArea: { paddingHorizontal: 0 },
  groupTitle: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xs },
});
