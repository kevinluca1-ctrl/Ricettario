import { Text, useTheme } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

/** "1 serving = about 4 cookies", or nothing when the recipe does not say it. */
export function ServingSize({ size }: { size: string | null | undefined }) {
  const { t } = useTranslation('recipes');
  const theme = useTheme();
  if (!size) return null;
  return (
    <Text variant="bodySmall" style={{ color: theme.colors.onSurfaceVariant }}>
      {t('detail.servingSize', { size })}
    </Text>
  );
}
