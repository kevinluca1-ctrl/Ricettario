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

describe('StableTextInput', () => {
  it('reports typing without setting the text back into the field', async () => {
    await render(<Harness />);
    const field = screen.getByTestId('field');
    expect(field.props.value).toBeUndefined();
    expect(field.props.defaultValue).toBe('Toast');

    await act(async () => fireEvent.changeText(field, 'Toast the rice'));
    // Same native field (not remounted), still uncontrolled.
    expect(screen.getByTestId('field')).toBe(field);
    expect(screen.getByTestId('field').props.value).toBeUndefined();
  });

  it('shows a value set from outside, e.g. a picked suggestion', async () => {
    await render(<Harness />);
    await act(async () => fireEvent.press(screen.getByText('pick')));
    expect(screen.getByTestId('field').props.defaultValue).toBe('Picked suggestion');
  });
});
