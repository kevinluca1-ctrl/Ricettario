import { BottomSheet } from './BottomSheet';
import { ListRow } from './ListRow';

const ON = 'radiobox-marked';
const OFF = 'radiobox-blank';

type Props<T extends string> = {
  visible: boolean;
  title: string;
  value: T;
  options: readonly { value: T; label: string; testID?: string }[];
  onChange: (value: T) => void;
  onDismiss: () => void;
};

/** One of several, as a sheet; choosing closes it. */
export function ChoiceSheet<T extends string>({
  visible,
  title,
  value,
  options,
  onChange,
  onDismiss,
}: Props<T>) {
  return (
    <BottomSheet visible={visible} onDismiss={onDismiss} title={title}>
      {options.map((option) => (
        <ListRow
          key={option.value}
          plain
          selected={option.value === value}
          icon={option.value === value ? ON : OFF}
          title={option.label}
          onPress={() => {
            onDismiss();
            onChange(option.value);
          }}
          testID={option.testID}
        />
      ))}
    </BottomSheet>
  );
}
