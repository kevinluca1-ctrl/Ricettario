import { fireEvent, render, screen } from '@testing-library/react-native';
import { PaperProvider } from 'react-native-paper';

import { lightTheme } from '@/theme';
import { ConfirmDialog, Pill, Section } from '@/ui';

function wrap(children: React.ReactNode) {
  return render(<PaperProvider theme={lightTheme}>{children}</PaperProvider>);
}

describe('ui primitives', () => {
  it('Pill shows its label and is pressable only with onPress', async () => {
    const onPress = jest.fn();
    await wrap(
      <>
        <Pill label="Vegan" testID="fact" />
        <Pill label="+3" variant="outline" onPress={onPress} testID="more" />
      </>,
    );
    expect(screen.getByText('Vegan')).toBeTruthy();
    expect(screen.getByTestId('fact').props.accessibilityRole).toBeUndefined();
    fireEvent.press(screen.getByTestId('more'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('Section shows its title above the content', async () => {
    await wrap(
      <Section title="Ingredients">
        <Pill label="Salt" />
      </Section>,
    );
    expect(screen.getByText('Ingredients')).toBeTruthy();
    expect(screen.getByText('Salt')).toBeTruthy();
  });

  // Keep last: an open Paper dialog stays modal and hides later tests' content in this file.
  it('ConfirmDialog calls back for both answers', async () => {
    const onCancel = jest.fn();
    const onConfirm = jest.fn();
    await wrap(
      <ConfirmDialog
        visible
        title="Delete?"
        body="It cannot be undone."
        cancelLabel="Cancel"
        confirmLabel="Delete"
        onCancel={onCancel}
        onConfirm={onConfirm}
        destructive
        confirmTestID="confirm"
      />,
    );
    expect(screen.getByText('It cannot be undone.')).toBeTruthy();
    fireEvent.press(screen.getByText('Cancel'));
    fireEvent.press(screen.getByTestId('confirm'));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
