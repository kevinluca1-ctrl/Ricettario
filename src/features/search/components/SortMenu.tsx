import { useState } from 'react';
import { Chip, Menu } from 'react-native-paper';
import { useTranslation } from 'react-i18next';

import { SORT_KEYS, type SortKey } from '../sortRecipes';

type Props = {
  value: SortKey;
  /** "Best match" is only offered while a text is searched. */
  searching: boolean;
  onChange: (key: SortKey) => void;
};

export function SortMenu({ value, searching, onChange }: Props) {
  const { t } = useTranslation('recipes');
  const [open, setOpen] = useState(false);
  return (
    <Menu
      visible={open}
      onDismiss={() => setOpen(false)}
      anchor={
        <Chip icon="sort" onPress={() => setOpen(true)} testID="sort-menu">
          {t(`search.sort.${value}`)}
        </Chip>
      }
    >
      {SORT_KEYS.filter((key) => key !== 'relevance' || searching).map((key) => (
        <Menu.Item
          key={key}
          title={t(`search.sort.${key}`)}
          leadingIcon={key === value ? 'check' : undefined}
          onPress={() => {
            setOpen(false);
            onChange(key);
          }}
          testID={`sort-${key}`}
        />
      ))}
    </Menu>
  );
}
