import type { ComponentRef } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Keyboard, StyleSheet, TextInput, View, type KeyboardMetrics } from 'react-native';

import { FormScroll } from '@/ui';
import { coveredBy, scrollToShow } from '@/ui/keyboardSpace';

const listeners: Record<string, () => void> = {};
let metrics: KeyboardMetrics | undefined;

beforeEach(() => {
  metrics = undefined;
  jest.spyOn(Keyboard, 'metrics').mockImplementation(() => metrics);
  jest.spyOn(Keyboard, 'addListener').mockImplementation((name, listener) => {
    listeners[name] = listener as () => void;
    return { remove: jest.fn() } as unknown as ReturnType<typeof Keyboard.addListener>;
  });
});
afterEach(() => jest.restoreAllMocks());

const space = () => StyleSheet.flatten(screen.getByTestId('form-scroll').props.style).paddingBottom;
const keyboard = (height: number) => {
  metrics = { screenX: 0, screenY: 900 - height, width: 412, height };
  listeners.keyboardDidShow?.();
};

// Found on the phone (2026-12-22): the keyboard covered the source field of the recipe form.
it('reserves the height of the keyboard, follows it, and gives the space back', async () => {
  // The page reaches from 100 to 900.
  let host: ComponentRef<typeof View> | null = null;
  await render(<View ref={(node) => void (host = node ?? host)} />);
  const measured = Object.getPrototypeOf(host) as ComponentRef<typeof View>;
  jest.spyOn(measured, 'measureInWindow').mockImplementation((done) => done(0, 100, 412, 800));
  await render(
    <FormScroll>
      <TextInput testID="field" />
    </FormScroll>,
  );
  expect(space()).toBe(0);
  await act(async () => keyboard(300));
  // Typing in a dialog above the page: the page stays as it is.
  expect(space()).toBe(0);
  await fireEvent(screen.getByTestId('form-scroll'), 'focus');
  expect(space()).toBe(300);
  await act(async () => keyboard(360));
  expect(space()).toBe(360);
  await act(async () => listeners.keyboardDidHide?.());
  expect(space()).toBe(0);
});

it('reserves only what is covered, below a bar at the bottom less than the keyboard', () => {
  expect(coveredBy(820, 600)).toBe(220);
  expect(coveredBy(500, 600)).toBe(0);
});

it('scrolls a hidden field above the keyboard and keeps the start of a very long one', () => {
  const visible = { top: 100, bottom: 600 };
  expect(scrollToShow({ top: 700, bottom: 760 }, visible)).toBe(160);
  expect(scrollToShow({ top: 300, bottom: 360 }, visible)).toBe(0);
  expect(scrollToShow({ top: 150, bottom: 900 }, visible)).toBe(50);
  expect(scrollToShow({ top: 50, bottom: 900 }, visible)).toBe(0);
});
