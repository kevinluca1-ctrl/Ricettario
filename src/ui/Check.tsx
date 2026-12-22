import { Checkbox } from 'react-native-paper';

type Props = {
  /** Spoken name: what is being ticked. The visible text next to the box is not read with it. */
  label: string;
  checked: boolean;
  onPress: () => void;
  testID?: string;
};

/** A tick box that tells a screen reader what it ticks. */
export function Check({ label, checked, onPress, testID }: Props) {
  // Paper hands the label on to the touchable but leaves it out of its types.
  const spoken = { accessibilityLabel: label };
  return (
    <Checkbox.Android
      {...spoken}
      status={checked ? 'checked' : 'unchecked'}
      onPress={onPress}
      testID={testID}
    />
  );
}
