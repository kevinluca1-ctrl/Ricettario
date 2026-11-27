import { useState } from 'react';
import { Chip, Menu } from 'react-native-paper';

type Props = {
  label: string;
  options: readonly { value: string; label: string }[];
  value: string | undefined;
  onChange: (value: string | undefined) => void;
  testID?: string;
};

/** A chip that opens a menu of options; shows the chosen value and can be cleared. */
export function FilterMenu({ label, options, value, onChange, testID }: Props) {
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  if (options.length === 0 && !selected) return null;

  return (
    <Menu
      visible={open}
      onDismiss={() => setOpen(false)}
      anchor={
        <Chip
          testID={testID}
          selected={!!selected}
          showSelectedOverlay
          icon={selected ? undefined : 'chevron-down'}
          onPress={() => setOpen(true)}
          onClose={selected ? () => onChange(undefined) : undefined}
        >
          {selected ? selected.label : label}
        </Chip>
      }
    >
      {options.map((option) => (
        <Menu.Item
          key={option.value}
          title={option.label}
          leadingIcon={option.value === value ? 'check' : undefined}
          onPress={() => {
            setOpen(false);
            onChange(option.value === value ? undefined : option.value);
          }}
        />
      ))}
    </Menu>
  );
}
