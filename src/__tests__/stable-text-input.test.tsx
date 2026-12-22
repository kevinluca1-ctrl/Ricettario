import { act, fireEvent, render, screen } from '@testing-library/react-native';
import fs from 'node:fs';
import path from 'node:path';
import { useState } from 'react';
import { StyleSheet } from 'react-native';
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

  // The fields used to be a mix of pills and rectangles (user report, 2026-12-22).
  it('has one look, set in one place', () => {
    const files = (dir: string): string[] =>
      fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) return entry.name === '__tests__' ? [] : files(full);
        return entry.name.endsWith('.tsx') ? [full] : [];
      });
    const root = path.join(__dirname, '../..');
    const own = [...files(path.join(root, 'app')), ...files(path.join(root, 'src'))].filter(
      (file) =>
        !file.endsWith('StableTextInput.tsx') &&
        /<(TextInput|RNTextInput)\b/.test(fs.readFileSync(file, 'utf8')),
    );
    expect(own).toEqual([]);
  });

  it('is round on all four corners', async () => {
    await render(<LaggingHarness />);
    const corners = ['TopLeft', 'TopRight', 'BottomLeft', 'BottomRight'];
    type Node = { props: { style?: object }; parent: Node | null };
    let node = screen.getByTestId('lagging') as unknown as Node | null;
    let style: Record<string, unknown> = {};
    while (node && style.borderWidth === undefined) {
      style = (StyleSheet.flatten(node.props.style) ?? {}) as Record<string, unknown>;
      node = node.parent;
    }
    expect(corners.map((corner) => style[`border${corner}Radius`])).toEqual([999, 999, 999, 999]);
  });
});
