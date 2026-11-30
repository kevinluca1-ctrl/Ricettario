import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Button, PaperProvider } from 'react-native-paper';

import { StableTextInput } from '@/components/StableTextInput';
import { lightTheme } from '@/theme';

function Harness() {
  const [text, setText] = useState('Toast');
  return (
    <PaperProvider theme={lightTheme}>
      <StableTextInput testID="field" label="Step" value={text} onChangeText={setText} multiline />
      <Button onPress={() => setText('Picked suggestion')}>pick</Button>
    </PaperProvider>
  );
}

/** Like a slow form: the parent catches up with typed text one tick late. */
function LaggingHarness() {
  const [text, setText] = useState('Ri');
  return (
    <PaperProvider theme={lightTheme}>
      <StableTextInput
        testID="lagging"
        label="Title"
        value={text}
        onChangeText={(next) => setTimeout(() => setText(next), 0)}
      />
    </PaperProvider>
  );
}

describe('StableTextInput', () => {
  it('shows typed text at once and keeps the same field', async () => {
    await render(<Harness />);
    const field = screen.getByTestId('field');
    await act(async () => fireEvent.changeText(field, 'Toast the rice'));
    expect(screen.getByTestId('field')).toBe(field);
    expect(screen.getByTestId('field').props.value).toBe('Toast the rice');
  });

  it('shows a value set from outside, e.g. a picked suggestion', async () => {
    await render(<Harness />);
    const field = screen.getByTestId('field');
    await act(async () => fireEvent.press(screen.getByText('pick')));
    expect(screen.getByTestId('field').props.value).toBe('Picked suggestion');
    // Still the same field: the keyboard would stay open.
    expect(screen.getByTestId('field')).toBe(field);
  });

  it('never shows an older text when the parent lags behind typing', async () => {
    jest.useFakeTimers();
    await render(<LaggingHarness />);
    const field = screen.getByTestId('lagging');
    for (const text of ['Ris', 'Riso', 'Risot']) {
      await act(async () => fireEvent.changeText(screen.getByTestId('lagging'), text));
      expect(screen.getByTestId('lagging').props.value).toBe(text);
    }
    await act(async () => {
      jest.runAllTimers();
    });
    expect(screen.getByTestId('lagging').props.value).toBe('Risot');
    expect(screen.getByTestId('lagging')).toBe(field);
    jest.useRealTimers();
  });
});
