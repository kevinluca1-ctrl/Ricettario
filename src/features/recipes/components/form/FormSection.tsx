import { StyleSheet, View } from 'react-native';
import { Button, Text } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { radius, spacing } from '@/theme';

/** Title of a block of the recipe form. */
export function FormSectionTitle({ title }: { title: string }) {
  return (
    <Text variant="titleMedium" style={formStyles.sectionTitle}>
      {title}
    </Text>
  );
}

/** Section title with a "Reorder" action, for the ingredient and step lists. */
export function FormSectionHeader({
  title,
  canReorder,
  onReorder,
  testID,
}: {
  title: string;
  canReorder: boolean;
  onReorder: () => void;
  testID: string;
}) {
  const { t } = useTranslation('recipes');
  return (
    <View style={formStyles.sectionHeader}>
      <Text variant="titleMedium" style={[formStyles.sectionTitle, formStyles.flex]}>
        {title}
      </Text>
      {canReorder ? (
        <Button compact icon="swap-vertical" onPress={onReorder} testID={testID}>
          {t('form.reorder')}
        </Button>
      ) : null}
    </View>
  );
}

/** Styles the form's sections share. */
export const formStyles = StyleSheet.create({
  flex: { flex: 1 },
  gapSm: { gap: spacing.sm },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  sectionTitle: { marginTop: spacing.sm },
  sectionHeader: { flexDirection: 'row', alignItems: 'center' },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: radius.sm,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  bold: { fontWeight: '700' },
  start: { alignSelf: 'flex-start' },
});
