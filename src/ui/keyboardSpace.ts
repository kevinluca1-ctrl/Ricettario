import { useCallback, useContext, useEffect, useRef, useState, type ComponentRef } from 'react';
import {
  Keyboard,
  Platform,
  useWindowDimensions,
  type KeyboardMetrics,
  type View,
} from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';

/** How much of an area the keyboard covers: from the top of the keyboard to the area's end. */
export function coveredBy(areaBottom: number, keyboardTop: number): number {
  return Math.max(0, Math.round(areaBottom - keyboardTop));
}

/**
 * How far to scroll so that a field stands above `bottom`. A field higher than the visible
 * part keeps its first line in view.
 */
export function scrollToShow(
  field: { top: number; bottom: number },
  visible: { top: number; bottom: number },
): number {
  const hidden = field.bottom - visible.bottom;
  return hidden <= 0 ? 0 : Math.max(0, Math.min(hidden, field.top - visible.top));
}

/** The open keyboard; the web knows none. */
const openKeyboard = () => (Platform.OS === 'web' ? undefined : Keyboard.metrics());

/** Android reports the height without the system bar below the keyboard. */
function keyboardTop(keyboard: KeyboardMetrics, windowHeight: number, systemBar: number): number {
  return Platform.OS === 'android'
    ? Math.min(keyboard.screenY, windowHeight - keyboard.height - systemBar)
    : keyboard.screenY;
}

/** How much of the window the open keyboard covers; 0 when it is closed. */
export function useKeyboardHeight(): number {
  const [covered, setCovered] = useState(0);
  const { height } = useWindowDimensions();
  const systemBar = useContext(SafeAreaInsetsContext)?.bottom ?? 0;
  useEffect(() => {
    const shown = Keyboard.addListener('keyboardDidShow', () => {
      const keyboard = openKeyboard();
      if (keyboard) setCovered(coveredBy(height, keyboardTop(keyboard, height, systemBar)));
    });
    const hidden = Keyboard.addListener('keyboardDidHide', () => setCovered(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [height, systemBar]);
  return covered;
}

/**
 * The space to keep free at the end of an area while the keyboard is open for one of its text
 * fields. Android draws apps from edge to edge and no longer shrinks them for the keyboard.
 * Fields in dialogs above the area do not count. Spread `area` on the View of the area.
 */
export function useKeyboardSpace() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const focused = useRef(false);
  const [space, setSpace] = useState(0);
  const { height: windowHeight } = useWindowDimensions();
  const systemBar = useContext(SafeAreaInsetsContext)?.bottom ?? 0;

  const update = useCallback(() => {
    const keyboard = openKeyboard();
    if (!keyboard || !focused.current) return;
    const top = keyboardTop(keyboard, windowHeight, systemBar);
    ref.current?.measureInWindow((_x, y, _width, height) => setSpace(coveredBy(y + height, top)));
  }, [windowHeight, systemBar]);

  useEffect(() => {
    // Sent again when the keyboard changes its height, for example for emoji.
    const shown = Keyboard.addListener('keyboardDidShow', update);
    const hidden = Keyboard.addListener('keyboardDidHide', () => setSpace(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, [update]);

  const onFocus = useCallback(() => {
    focused.current = true;
    update();
  }, [update]);
  const onBlur = useCallback(() => {
    focused.current = false;
  }, []);

  return { space, focused, area: { ref, onFocus, onBlur, onLayout: update } };
}
