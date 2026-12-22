import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ActionSheet, Chip } from '@/ui';

import { SORT_KEYS, type SortKey } from '../sortRecipes';

type Props = {
  value: SortKey;
  /** "Best match" is only offered while a text is searched. */
  searching: boolean;
  onChange: (key: SortKey) => void;
};

const SORT_ICONS: Record<SortKey, string> = {
  relevance: 'magnify',
  favorites: 'star-outline',
  title: 'sort-alphabetical-ascending',
  recent: 'calendar-plus',
  edited: 'pencil-outline',
  quickest: 'timer-outline',
  athome: 'fridge-outline',
};

export function SortMenu({ value, searching, onChange }: Props) {
  const { t } = useTranslation('recipes');
  const [open, setOpen] = useState(false);
  return (
    <>
      <Chip icon="sort" opensMenu onPress={() => setOpen(true)} testID="sort-menu">
        {t(`search.sort.${value}`)}
      </Chip>
      <ActionSheet
        visible={open}
        onDismiss={() => setOpen(false)}
        title={t('search.sort.label')}
        groups={[
          SORT_KEYS.filter((key) => key !== 'relevance' || searching).map((key) => ({
            key,
            title: t(`search.sort.${key}`),
            icon: key === value ? 'check' : SORT_ICONS[key],
            onPress: () => onChange(key),
            testID: `sort-${key}`,
          })),
        ]}
      />
    </>
  );
}
